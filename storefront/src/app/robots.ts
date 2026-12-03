import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/rooms', '/api/connect/', '/connect/'],
    },
    sitemap: 'https://salesautonomy.com/sitemap.xml',
  };
}
