# Birthday greetings

This Cloudflare Worker reads the public member list, checks birthdays against the current date in `Europe/Berlin`, and creates short German greetings from each member's name, function, and entry date. It uses local templates only; member details are not sent to an AI provider. The response is cached per day, requests are limited to 60 per IP per minute, and only the configured site origins are allowed.

## Deploy

1. Install or use Wrangler and log in to the Cloudflare account:

   ```powershell
   npx wrangler login
   ```

2. Deploy the Worker:

   ```powershell
   npx wrangler deploy --config workers\birthday-greeting\wrangler.toml
   ```

   Wrangler prints the Worker URL. The birthday endpoint is that URL followed by `/api/birthday`.

3. In the GitHub repository settings, add the Actions **repository variable** `BIRTHDAY_GREETING_URL` with the complete HTTPS endpoint, for example `https://bgb-birthday-greeting.<workers-subdomain>.workers.dev/api/birthday`.

4. Push or manually run the GitHub Pages workflow to rebuild the site with the endpoint configured.

The Worker allows the production site and `http://localhost:4321` by default. Change `ALLOWED_ORIGINS` if the site is hosted at a different origin. If rate-limit namespace ID `725002` is already used by another Worker in the Cloudflare account, change it to a unique numeric ID before deploying.
