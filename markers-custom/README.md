## Custom Nodes example

Initialize a map with custom map Nodes based on geoJson data which displays an alert detail when clicked, persisted in Supabase.

![Demo gif](https://i.imgur.com/AXzzNic.gif)

### Run it

    git clone https://github.com/mapbox/mapbox-react-examples.git

    cd mapbox-react-examples/markers-custom
    npm install
    npm start

    open http://localhost:3000/

### Access token

    mapboxgl.accessToken = // YOUR_API_KEY_HERE

Replace the [API key](https://docs.mapbox.com/help/getting-started/access-tokens/) in `src/Map.js`.

Runs the app from http://localhost:3000

### Supabase persistence

Set these environment variables (Create React App requires the `REACT_APP_` prefix):

    REACT_APP_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
    REACT_APP_SUPABASE_ANON_KEY=YOUR_ANON_KEY

Create the `nodes` table (no auth/permissions configured yet):

```sql
create table if not exists public.nodes (
  id text primary key,
  lat double precision not null,
  lng double precision not null,
  alt double precision,
  content text,
  created_at timestamptz not null default now()
);
```
