import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui';

export function DemoLink({ placement }: { placement: 'hero' | 'sticky' | 'final' }) {
  return (
    <Button size="lg" asChild className={placement === 'hero' ? 'max-sm:w-full' : 'w-full sm:w-auto'}>
      <Link to="/youtube-demo?onboarding=true" data-demo={placement}
        onClick={() => performance.mark?.('home/demo/' + placement)}>
        <FormattedMessage id="homePage.hero.ctaPrimary" defaultMessage="Try for free" />
        <ArrowRight aria-hidden="true" />
      </Link>
    </Button>
  );
}
