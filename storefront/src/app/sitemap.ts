import type { MetadataRoute } from 'next';

const BASE = 'https://salesautonomy.com';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const routes = [
    { path: '', priority: 1.0 },
    { path: '/trust', priority: 0.9 },
    { path: '/accuracy', priority: 0.9 },
    { path: '/sample', priority: 0.9 },
    { path: '/pricing', priority: 0.9 },
    { path: '/pilot', priority: 0.9 },
    { path: '/how-it-works', priority: 0.8 },
    { path: '/use-cases', priority: 0.8 },
    { path: '/partners', priority: 0.8 },
    { path: '/privacy', priority: 0.7 },
    { path: '/terms', priority: 0.7 },
    { path: '/legal/dpa', priority: 0.7 },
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
