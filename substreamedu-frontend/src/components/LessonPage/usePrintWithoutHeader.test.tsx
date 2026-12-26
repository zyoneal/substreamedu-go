import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { usePrintWithoutHeader } from './usePrintWithoutHeader';

const Lesson = () => {
  usePrintWithoutHeader();
  return <main><header>Lesson title</header></main>;
};
const page = (lesson = true) => <><header>Site</header>{lesson && <Lesson />}</>;
const print = () => fireEvent(window, new Event('beforeprint'));

it('takes only the header of the site out while a lesson is printed', () => {
  render(page());
  print();
  print();
  expect(screen.getByText('Site')).not.toBeVisible();
  expect(screen.getByText('Lesson title')).toBeVisible();
  fireEvent(window, new Event('afterprint'));
  expect(screen.getByText('Site')).toBeVisible();
  expect(screen.getByText('Site').style.display).toBe('');
});

it('brings the header back when the end of the print is lost or the lesson is left', () => {
  const { rerender } = render(page());
  print();
  fireEvent.pointerDown(document.body);
  expect(screen.getByText('Site')).toBeVisible();
  print();
  rerender(page(false));
  expect(screen.getByText('Site')).toBeVisible();
  print();
  expect(screen.getByText('Site')).toBeVisible();
});
