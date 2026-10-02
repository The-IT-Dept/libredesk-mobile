# Feature parity with the Libredesk web UI

Daily use
- [ ] 1. New conversation: outbound email, or WhatsApp via template (POST /api/v1/conversations)
- [x] 2. Email recipients: To/CC/BCC editing, reply-all prefill like the web
- [x] 3. Contact panel: details (editable), previous conversations, custom attributes (contact + conversation)
- [x] 4. @mentions in private notes (agents and teams)
- [x] 5. SLA badges in lists and the conversation
- [x] 6. Collision warning: "Someone is replying…" (websocket typing events, send ours)
- [x] 7. Drafts shared with the web (GET /drafts, POST/DELETE /conversations/{uuid}/draft)
- [x] 8. Email HTML rendering (react-native-webview, auto height)

Nice to have
- [ ] 9. Notifications inbox (bell)
- [x] 10. List sorting
- [x] 11. Bulk actions (multi-select resolve / assign / team)
- [x] 12. Message actions: copy, delete private note
- [x] 13. Custom snooze date and time
- [ ] 14. Profile: name and avatar
- [ ] 15. Notification email links open in the app (universal links)
- [ ] 16. iPad split view
