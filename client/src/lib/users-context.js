import { createContext, useContext } from 'react'

export const UsersContext = createContext(null)

export function useUsers() {
  return useContext(UsersContext)
}
