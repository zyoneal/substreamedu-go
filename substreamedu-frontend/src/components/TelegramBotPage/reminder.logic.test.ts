import { digitsOf, reminderCommand, zoneOf } from './reminder.logic';

it('writes the command the bot understands', () => {
    expect(reminderCommand('08:15', zoneOf('Europe/Kiev'), 'homework')).toBe('/reminders 08:15 Europe/Kyiv homework');
    expect(reminderCommand('', 'UTC', 'all')).toBe('');
    expect(zoneOf(undefined)).toBe('UTC');
});

it('shows a clock even before a time is chosen', () => {
    expect(digitsOf('18:30')).toEqual(['1', '8', '3', '0']);
    expect(digitsOf('')).toEqual(['–', '–', '–', '–']);
});
