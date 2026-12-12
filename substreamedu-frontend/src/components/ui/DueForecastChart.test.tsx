import React from 'react';
import { render, screen } from '@testing-library/react';
import { DueForecastChart } from './DueForecastChart';

describe('DueForecastChart', () => {
    it('renders 7 forecast columns with total and accessible summary', () => {
        const startDate = new Date(2026, 11, 9); // Wed Dec 9, 2026
        render(
            <DueForecastChart
                counts={[12, 5, 0, 8, 3, 0, 2]}
                startDate={startDate}
            />
        );

        const chart = screen.getByRole('img', {
            name: /7-day FSRS review forecast: Now 12, Thu 5, Fri 0, Sat 8, Sun 3, Mon 0, Tue 2/i,
        });
        expect(chart).toBeInTheDocument();
        expect(screen.getByText('30 total')).toBeInTheDocument();
        expect(screen.getByText('Now')).toBeInTheDocument();
        expect(screen.getByText('Thu')).toBeInTheDocument();
    });

    it('normalizes short or negative inputs safely to 7 non-negative buckets', () => {
        render(<DueForecastChart counts={[-4, 3]} startDate={new Date(2026, 11, 9)} />);

        expect(screen.getByText('3 total')).toBeInTheDocument();
        const chart = screen.getByRole('img', {
            name: /Now 0, Thu 3, Fri 0, Sat 0, Sun 0, Mon 0, Tue 0/i,
        });
        expect(chart).toBeInTheDocument();
    });
});
