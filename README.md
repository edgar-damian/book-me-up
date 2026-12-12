# book-me-up

Appointment booking app for barbers and other chair-based service workers.

## 1. Install the prerequisites

| Tool | Version | Get it from |
| --- | --- | --- |
| git | any | your package manager |
| Node.js (includes npm) | 22.22 or newer (24 recommended) | https://nodejs.org |
| uv | any recent | https://docs.astral.sh/uv/getting-started/installation/ |

You don't need to install Python. uv downloads the version the API needs (3.12.12) the first time `./start.sh` runs.

## 2. Run it

```bash
./start.sh              # build the site and start it on http://localhost:3000
./start.sh --dev        # reload on save instead (site on http://localhost:5173)
./start.sh --port 4000  # serve the site on another port
```

`start.sh` checks your tools, installs every dependency, builds the site, starts the API
on `127.0.0.1:8000` and the website, and prints the URL to open. You can run it again
safely. Ctrl+C stops both.

> [!NOTE]
> The Supabase keys are secrets, so they aren't in the repo. Without them (step 3),
> `./start.sh` still installs and starts everything, but only the home page works.

## 3. Add the API keys

The API reads its Supabase keys from `server/.env`:

```bash
cp server/.env.example server/.env   # then fill in the values
```

To get the values from a Supabase project of your own:

1. Create a supabse project at https://supabase.com/dashboard.
2. In its SQL Editor, run `server/sql/create_tables.sql`, then `server/sql/mock_data.sql` (if you need/want my mock data).
3. Fill in `server/.env`. Each value's comment in `.env.example` says where to find it in
   the dashboard.
4. Run `./start.sh` again.

Without that file, `start.sh` prints a warning, skips the API, and starts only the
website. The home page works, but pages that load shop or barber data don't.

The website also needs `SESSION_SECRET`, which signs the login cookie. `start.sh` and
`deploy/setup-ec2.sh` generate it for you. Any other way of running the site
(`npm run dev` on its own, Docker, another host) needs it set by hand, in `client/.env`
or the environment, to a random value such as the output of `openssl rand -hex 32`.
Without it, only logging in fails.

## Database

The database is hosted on Supabase, so there is nothing to set up locally and `start.sh`
never changes it. The schema is `server/sql/create_tables.sql` and the sample data is
`server/sql/mock_data.sql`. Both are run once, by hand, in the Supabase SQL editor.

## Tests

From the project folder: `cd server && uv run pytest` for the API, and
`cd client && npm test` for the website. Neither needs the API keys. To run with only one line: `(cd server && uv run pytest) && (cd client && npm ci && npm test)`

## Deploy to AWS EC2

Launch an Ubuntu 24.04 instance and open ports 22 and 80 in its security group. Then,
from the project folder, copy the deploy scripts over and run the one-time setup (it
installs Node, uv and nginx, and registers the website and API as services):

```bash
scp -i ~/keys/<key>.pem -r deploy ubuntu@<PUBLIC-IP>:~
ssh -i ~/keys/<key>.pem ubuntu@<PUBLIC-IP> 'sudo bash deploy/setup-ec2.sh'
```

Copy the API keys to the server, then deploy:

```bash
{ cat server/.env; echo APP_ENV=production; echo CORS_ORIGINS=http://<PUBLIC-IP>; } | ssh -i ~/keys/<key>.pem ubuntu@<PUBLIC-IP> 'sudo sh -c "umask 077; cat > /etc/book-me-up/api.env"'
./deploy/deploy.sh -h <PUBLIC-IP> -i ~/keys/<key>.pem
```

`deploy.sh` runs the tests, builds the site on your machine and copies it over, so the
server never clones the repo. Open `http://<PUBLIC-IP>` when it finishes, and run
`deploy.sh` again to ship new code.
