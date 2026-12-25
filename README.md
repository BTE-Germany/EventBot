# BTE Germany EventBot

# What is this?

This bot is supposed to simplify the submission and judging of buildings built during an Event. It connects Discord and Minecraft accounts for seamless integration. An API is provided to create a leaderboard.

# Quickstart
To get started, run the following commands in  a new folder

```
$ curl -O https://raw.githubusercontent.com/BTE-Germany/EventBot/DiscordJS/docker-compose.yml
$ docker pull ghcr.io/bte-germany/eventbot:latest
$ docker pull postgres:14.1-alpine
$ docker-compose up -d
```

The port 6970 will be exposed for management of the built-in database. If you do not want to use the built-in database or don't want this port to be exposed, please edit the `docker-compose.yml` file accordingly. 
The port 6969 will be exposed for access to the built-in API. If you do not want to use the built-in API or don't want this port to be exposed, please edit the `docker-compose.yml` file accordingly.

# Plot mode

Set `EVENT_MODE=plot` for an event with a single build team that is checked by the plot team (the role in `PING_ROLE`):

- **Submitting:** `/submit` takes coordinates, up to 3 screenshots and an optional note. A message in the submission channel works too: coordinates in the first line, an optional note below, at least one image. No `/register` is needed, builders are added on their first submission under their Discord name.
- **Reviewing:** `/review id ergebnis [anmerkung]`. *Ja* accepts the build with 1, 2 or 3 points, *Nein* asks for an improvement (a note is required then; the builder gets it by DM and on the build). Reviewing a build again overwrites the previous result, so `/review` also corrects mistakes.
- **Improvements:** the builder clicks *Verbesserung melden* under the build. It goes back to "waiting for review" and the plot team is pinged in the judge channel.
- **Points:** the team total (sum of all accepted builds) is shown on the leaderboard message, in `/stats` and on the status page, together with each member's contribution.

`/judge`, `/correct` and `/register` are not available in this mode, `/review` is not available in the classic mode. Remember to allow the plot team role to use `/review` under *Server Settings > Integrations*.

# Status page

Every 5 minutes the bot renders a self-contained HTML status page and uploads it to the image storage (`AZURE_STORAGE_CONNECTION_STRING` / `CONTAINER_NAME`, served via `CDN_URL`). It shows:

- Bot health (online, uptime, Discord latency, memory)
- Event numbers: builders, builds by status, longest wait for a judge, points, categories
- Charts: submissions per day (14 days), score distribution, reference types
- Top 10 builders, latest builds, judge activity
- An activity feed (registrations, submissions, judging, corrections, deletions) with every point change, filterable and searchable

The page includes judge names and correction reasons, so by default it is uploaded to an unguessable path (`wichtig/stats-<hash>.html`, stable as long as the bot token stays the same). The full URL is logged on startup. Set `STATS_PAGE_PATH` to choose a different path. Files under `wichtig/` are kept by `/clearimages`.
