import { roomOfPage } from './pageRooms';

it('knows the colour of a page before its code has arrived', () => {
    expect(roomOfPage('/profile')).toBe('me');
    expect(roomOfPage('/songs/')).toBe('song');
    expect(roomOfPage('/groups/42')).toBe('class');
    expect(roomOfPage('/teacher')).toBe('lesson');
    expect(roomOfPage('/lesson/token')).toBe('lesson');
    expect(roomOfPage('/')).toBe('open');
    expect(roomOfPage('/books')).toBeNull();
    expect(roomOfPage('/constructor')).toBeNull();
});
