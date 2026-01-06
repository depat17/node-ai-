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

### Zones

Create the `zones` table:

```sql
create table if not exists public.zones (
  id text primary key,
  type text not null check (type in ('free', 'rent', 'forbidden')),
  shape jsonb not null
);
```

`shape` supports:
- **Polygon**: `{ "kind": "polygon", "coordinates": [[lng,lat], [lng,lat], ...] }`
- **Circle**: `{ "kind": "circle", "center": [lng,lat], "radius_m": 500 }`

Example rows:

```sql
insert into public.zones (id, type, shape) values
('downtown-forbidden', 'forbidden', '{"kind":"polygon","coordinates":[[-87.65,41.88],[-87.62,41.88],[-87.62,41.86],[-87.65,41.86]]}'),
('lake-rent', 'rent', '{"kind":"circle","center":[-87.60,41.90],"radius_m":1200}');
```
