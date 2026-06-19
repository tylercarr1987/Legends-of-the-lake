/** @type {import('next').NextConfig} */
const nextConfig = {
  // react-leaflet v4 can't survive StrictMode's dev double-mount (the
  // MapContainer throws on remount). Off avoids the dev error overlay on the
  // map screens; production renders once regardless.
  reactStrictMode: false,
  images: {
    // Catch photos + species art are served from Supabase Storage.
    remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co' }],
    formats: ['image/avif', 'image/webp'],
  },
};

export default nextConfig;
