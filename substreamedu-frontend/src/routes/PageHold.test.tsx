import React, { lazy, Suspense } from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { render } from '../testUtils/intl';
import { PageHold, PageProgress } from './PageHold';

const Where = () => <output>{useLocation().pathname}</output>;
const First = () => {
  const [params, setParams] = useSearchParams();
  return <><h1>First {params.get('v')}</h1><button onClick={() => setParams({ v: '2' })}>query</button></>;
};

const open = () => {
  let arrive!: () => void;
  const Second = lazy(() => new Promise<{ default: React.FC }>(resolve => {
    arrive = () => resolve({ default: () => <h1>Second</h1> });
  }));
  render(
    <MemoryRouter initialEntries={['/first']}>
      <PageHold>
        <Where /><PageProgress /><Link to="/second">go</Link><Link to="/first">back</Link>
        <Suspense fallback={<p>empty screen</p>}>
          <Routes><Route path="/first" element={<First />} /><Route path="/second" element={<Second />} /></Routes>
        </Suspense>
      </PageHold>
    </MemoryRouter>, 'en');
  return { arrive: () => act(async () => { arrive(); }) };
};

it('keeps the page and its address until the next one has loaded', async () => {
  const { arrive } = open();
  fireEvent.click(screen.getByText('go'));
  expect(screen.getByRole('heading', { name: 'First' })).toBeVisible();
  expect(screen.getByText('/first')).toBeInTheDocument();
  expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  expect(screen.queryByText('empty screen')).toBeNull();
  await arrive();
  expect(screen.getByRole('heading', { name: 'Second' })).toBeVisible();
  expect(screen.getByText('/second')).toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
});

it('stays when the visitor changes their mind', async () => {
  const { arrive } = open();
  fireEvent.click(screen.getByText('go'));
  fireEvent.click(screen.getByText('back'));
  await arrive();
  expect(screen.getByRole('heading', { name: 'First' })).toBeVisible();
  expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
});

it('shows a change of the query at once', () => {
  open();
  fireEvent.click(screen.getByText('query'));
  expect(screen.getByRole('heading', { name: 'First 2' })).toBeVisible();
  expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
});
