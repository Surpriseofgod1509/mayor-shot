# Mayor Shot

Preview of the new Mayor Shot site (photography and video, Toronto and the GTA).

- `index.html` is the main page
- `book.html` is the booking page. It opens WhatsApp with the booking typed out, and the client presses send.
- `img/` and `video/` hold the photos and videos



## Cloudflare

`wrangler.jsonc` and `cloudflare/` run the version for mayorshot.ca. It uses the same photos and videos, and `cloudflare/worker.js` emails each booking to Mayor. Test it with `node cloudflare/test.mjs`.
