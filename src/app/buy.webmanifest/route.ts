import manifest from '../manifest';

export const dynamic = 'force-static';

/** The To Buy icon. Its own id keeps it separate from the main HomeKart icon. */
export function GET() {
  return Response.json(
    {
      ...manifest(),
      id: '/buy',
      name: 'HomeKart To Buy',
      short_name: 'To Buy',
      start_url: '/?tab=shop',
      theme_color: '#fbbf24',
      icons: [192, 512].map((size) => ({
        src: `/buy-${size}.png`,
        sizes: `${size}x${size}`,
        type: 'image/png',
      })),
    },
    { headers: { 'Content-Type': 'application/manifest+json' } }
  );
}
