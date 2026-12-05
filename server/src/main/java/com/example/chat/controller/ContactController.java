package com.example.chat.controller;

import com.example.chat.dto.Dtos.ContactDto;
import com.example.chat.service.ContactService;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/contacts")
public class ContactController {
    private final ContactService contacts;

    public ContactController(ContactService contacts) { this.contacts = contacts; }

    @GetMapping
    public List<ContactDto> list(Authentication auth) { return contacts.list(uid(auth)); }

    @GetMapping("/lookup")
    public ContactDto lookup(Authentication auth, @RequestParam String identifier) {
        if (identifier.isBlank() || identifier.length() > 254) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hãy nhập username hoặc Gmail hợp lệ");
        }
        return contacts.find(uid(auth), identifier);
    }

    @PostMapping("/{peer}/request")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void request(Authentication auth, @PathVariable long peer) { contacts.request(uid(auth), peer); }

    @PutMapping("/{peer}/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void accept(Authentication auth, @PathVariable long peer) { contacts.accept(uid(auth), peer); }

    @DeleteMapping("/{peer}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(Authentication auth, @PathVariable long peer) { contacts.remove(uid(auth), peer); }

    @PutMapping("/{peer}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void block(Authentication auth, @PathVariable long peer) { contacts.block(uid(auth), peer, true); }

    @DeleteMapping("/{peer}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(Authentication auth, @PathVariable long peer) { contacts.block(uid(auth), peer, false); }

    private static long uid(Authentication auth) { return (Long) auth.getPrincipal(); }
}
