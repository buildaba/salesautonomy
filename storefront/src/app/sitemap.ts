import type { MetadataRoute } from 'next';

const BASE = 'https://www.salesautonomy.com';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const routes = [
    { path: '', priority: 1.0 },
    { path: '/how-it-works', priority: 0.9 },
    { path: '/pricing', priority: 0.9 },
    { path: '/start', priority: 0.9 },
    { path: '/trust', priority: 0.8 },
    { path: '/privacy', priority: 0.7 },
    { path: '/terms', priority: 0.7 },
    { path: '/legal/dpa', priority: 0.6 },
    { path: '/legal/aup', priority: 0.6 },
    { path: '/legal/refund', priority: 0.6 },
  ];

  return routes.map((r) => ({
    url: `${BASE}${r.path}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: r.priority,
  }));
}
