import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, errorMessage } from './api'

const LIMIT = 15
const BOTTOM_GAP = 48

function merge(existing, incoming) {
  const messages = new Map(existing.map((message) => [message.id, message]))
  for (const message of incoming) messages.set(message.id, message)
  return [...messages.values()].sort((a, b) => a.id - b.id)
}

function nearBottom(view) {
  return view && view.scrollHeight - view.scrollTop - view.clientHeight <= BOTTOM_GAP
}

export function useConversation(id, client, revision, viewRef, onChanged, onClosed, listenForMessageChanges) {
  const scrollPlan = useRef(null)
  const readCursor = useRef(0)
  const paging = useRef(false)
  const requestRef = useRef(null)
  const edits = useRef(new Map())
  const [thread, setThread] = useState({ items: [], loading: true, cursor: null, hasMore: false })
  const [detail, setDetail] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [retry, setRetry] = useState(0)
  const [showJump, setShowJump] = useState(false)
  const [removedMessages, setRemovedMessages] = useState(new Set())
  const { items } = thread

  const visible = useCallback((page) => page.map((message) => {
    const change = edits.current.get(message.id)
    return change === null || (change && change.editVersion >= message.editVersion) ? change : message
  }).filter(Boolean), [])

  const receive = useCallback((message, force = false) => {
    const updates = visible([message])
    if (!updates.length) return
    if (force || nearBottom(viewRef.current)) scrollPlan.current ??= { bottom: true }
    setThread((old) => ({ ...old, items: merge(old.items, updates) }))
  }, [viewRef, visible])

  const removeFromBrowsers = useCallback((messageId) => {
    setRemovedMessages((old) => old.has(messageId) ? old : new Set(old).add(messageId))
  }, [])

  const removeMessage = useCallback((messageId) => {
    edits.current.set(messageId, null)
    removeFromBrowsers(messageId)
    setThread((old) => ({ ...old, items: old.items.filter((message) => message.id !== messageId) }))
  }, [removeFromBrowsers])

  const applyEdit = useCallback((message) => {
    const previous = edits.current.get(message.id)
    if (previous === null || previous?.editVersion > message.editVersion) return
    edits.current.set(message.id, message)
    if (message.recalledAt) removeFromBrowsers(message.id)
    setThread((old) => ({
      ...old,
      items: old.items.map((item) => item.id === message.id && item.editVersion <= message.editVersion ? message : item),
    }))
  }, [removeFromBrowsers])

  useEffect(() => {
    const controller = new AbortController()
    const unsubscribe = listenForMessageChanges(id, ({ messageId, messageAction }) => {
      if (messageAction === 'HIDE') {
        removeMessage(messageId)
        return
      }
      if (messageAction === 'RECALL') removeFromBrowsers(messageId)
      api.message(id, messageId, controller.signal).then((message) => {
        if (!controller.signal.aborted) applyEdit(message)
      }).catch((error) => {
        if (!controller.signal.aborted && error.response?.status === 404) removeMessage(messageId)
      })
    })
    return () => { controller.abort(); unsubscribe() }
  }, [id, listenForMessageChanges, applyEdit, removeFromBrowsers, removeMessage])

  useEffect(() => {
    if (!client?.connected) return
    const subscription = client.subscribe('/topic/conversations.' + id, ({ body }) => receive(JSON.parse(body)))
    return () => { if (client.connected) subscription.unsubscribe() }
  }, [id, client, receive])

  useEffect(() => {
    const controller = new AbortController()
    requestRef.current = controller
    api.history(id, undefined, LIMIT, controller.signal).then((page) => {
      if (controller.signal.aborted) return
      scrollPlan.current = { bottom: true }
      const visiblePage = visible(page)
      setThread((old) => ({
        ...old, items: merge(old.items, visiblePage), cursor: page.at(-1)?.id ?? null,
        hasMore: page.length === LIMIT, loading: false, error: '',
      }))
    }).catch((error) => {
      if (!controller.signal.aborted) setThread((old) => ({ ...old, loading: false, error: errorMessage(error) }))
    })
    return () => controller.abort()
  }, [id, retry, visible])

  useEffect(() => {
    const controller = new AbortController()
    api.state(id, controller.signal).then((state) => {
      if (controller.signal.aborted) return
      setDetail(state)
      setDetailError('')
    }).catch((error) => {
      if (controller.signal.aborted) return
      if ([403, 404].includes(error.response?.status)) onClosed(id)
      else setDetailError(errorMessage(error))
    })
    return () => controller.abort()
  }, [id, revision, retry, onClosed])

  function reload() {
    setThread((old) => ({ ...old, loading: true, error: '' }))
    setRetry((value) => value + 1)
  }

  useLayoutEffect(() => {
    const view = viewRef.current
    const plan = scrollPlan.current
    scrollPlan.current = null
    if (!view || !plan) return
    if (plan.bottom) view.scrollTop = view.scrollHeight
    else {
      const anchor = view.querySelector('[data-message-id="' + plan.id + '"]')
      if (anchor) view.scrollTop += anchor.getBoundingClientRect().top - plan.top
    }
  }, [items, viewRef])

  const latest = items.at(-1)?.id
  const markVisible = useCallback(() => {
    if (!latest || latest <= readCursor.current || !nearBottom(viewRef.current)
      || document.visibilityState !== 'visible' || !document.hasFocus()) return
    const previous = readCursor.current
    readCursor.current = latest
    api.markRead(id, latest).then(() => onChanged(id)).catch(() => {
      if (readCursor.current === latest) readCursor.current = previous
    })
  }, [id, latest, viewRef, onChanged])

  useEffect(() => {
    if (!thread.loading) markVisible()
    window.addEventListener('focus', markVisible)
    document.addEventListener('visibilitychange', markVisible)
    return () => {
      window.removeEventListener('focus', markVisible)
      document.removeEventListener('visibilitychange', markVisible)
    }
  }, [thread.loading, markVisible])

  async function loadOlder() {
    if (thread.loading || !thread.hasMore || !thread.cursor || paging.current) return
    const { signal } = requestRef.current
    paging.current = true
    setThread((old) => ({ ...old, loadingOlder: true, olderError: '' }))
    try {
      const page = await api.history(id, thread.cursor, LIMIT, signal)
      if (signal.aborted) return
      const view = viewRef.current
      const first = [...view.querySelectorAll('[data-message-id]')].find(
        (element) => element.getBoundingClientRect().bottom >= view.getBoundingClientRect().top,
      )
      if (first) scrollPlan.current = { id: first.dataset.messageId, top: first.getBoundingClientRect().top }
      const visiblePage = visible(page)
      setThread((old) => ({
        ...old, items: merge(old.items, visiblePage), cursor: page.at(-1)?.id ?? old.cursor,
        hasMore: page.length === LIMIT, loadingOlder: false,
      }))
    } catch (error) {
      if (!signal.aborted) setThread((old) => ({ ...old, loadingOlder: false, olderError: errorMessage(error) }))
    } finally {
      paging.current = false
    }
  }

  function scroll(event) {
    const view = event.currentTarget
    setShowJump(!nearBottom(view))
    if (view.scrollTop <= 30 && !thread.olderError) void loadOlder()
    markVisible()
  }

  function jumpToLatest() {
    if (viewRef.current) viewRef.current.scrollTop = viewRef.current.scrollHeight
    setShowJump(false)
    markVisible()
  }

  async function send(content, file) {
    const saved = file ? await api.sendAttachment(id, file, content) : await api.send(id, content)
    if (!requestRef.current?.signal.aborted) receive(saved, true)
    onChanged(id)
  }

  async function hide(messageId) {
    await api.hideMessage(id, messageId)
    removeMessage(messageId)
    onChanged(id)
  }

  async function recall(messageId) {
    applyEdit(await api.recallMessage(id, messageId))
    onChanged(id)
  }

  async function react(messageId, emoji) {
    applyEdit(await api.react(id, messageId, emoji))
  }

  return { thread, detail, detailError, reload, loadOlder, showJump, scroll, jumpToLatest, send,
    hide, recall, react, removedMessages }
}
