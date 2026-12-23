import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/rooms', '/api/connect/', '/connect/', '/radar', '/api/radar'],
    },
    sitemap: 'https://www.salesautonomy.com/sitemap.xml',
  };
}
