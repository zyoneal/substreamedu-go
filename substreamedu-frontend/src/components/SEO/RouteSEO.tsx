import React from 'react';
import { useIntl } from 'react-intl';
import { useLocation } from 'react-router-dom';
import { SEO } from './SEO';
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  resolveRouteSeo,
} from './routeSeoConfig';

export const RouteSEO: React.FC = () => {
  const intl = useIntl();
  const { pathname } = useLocation();
  const meta = resolveRouteSeo(pathname);

  if (!meta) {
    return null;
  }

  return (
    <SEO
      title={/^\/login\/?$/.test(pathname)
        ? intl.formatMessage({ id: 'login.title', defaultMessage: 'Sign in without a password' })
        : meta.title}
      description={meta.description}
      canonicalUrl={buildCanonicalUrl(meta.canonicalPath)}
      robots={meta.robots}
      jsonLd={buildBreadcrumbJsonLd(meta)}
    />
  );
};
