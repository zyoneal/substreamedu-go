import React from 'react';
import { useLocation } from 'react-router-dom';
import { SEO } from './SEO';
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  resolveRouteSeo,
} from './routeSeoConfig';

export const RouteSEO: React.FC = () => {
  const { pathname } = useLocation();
  const meta = resolveRouteSeo(pathname);

  if (!meta) {
    return null;
  }

  return (
    <SEO
      title={meta.title}
      description={meta.description}
      canonicalUrl={buildCanonicalUrl(meta.canonicalPath)}
      robots={meta.robots}
      jsonLd={buildBreadcrumbJsonLd(meta)}
    />
  );
};
