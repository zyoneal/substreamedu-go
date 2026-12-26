import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { DueField } from './DueField';

const Field = () => {
  const [due, setDue] = useState('');
  return <IntlProvider locale="en"><label htmlFor="due">Due</label><DueField id="due" type="datetime-local" value={due} onChange={setDue} /></IntlProvider>;
};

it('says in words that no deadline is set and lets a chosen one be removed', () => {
  render(<Field />);
  expect(screen.getByText('No deadline')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Due'), { target: { value: '2027-01-05T10:00' } });
  expect(screen.queryByText('No deadline')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'No deadline' }));
  expect(screen.getByLabelText('Due')).toHaveValue('');
  expect(screen.getByText('No deadline')).toBeInTheDocument();
});
