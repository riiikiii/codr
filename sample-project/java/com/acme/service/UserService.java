package com.acme.service;

import com.acme.model.User;
import java.util.HashMap;
import java.util.Map;

public class UserService {
    private final Map<String, User> users = new HashMap<>();

    public User register(String id, String name) {
        User created = new User(id, name);
        users.put(created.getId(), created);
        return created;
    }

    public User findUser(String id) {
        return users.get(id);
    }
}
