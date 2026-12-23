import { generationSource, selectRange } from './LessonStudio.logic';

it('keeps both ends of a large UTF-8 track inside the gateway budget', () => {
  const track = Array.from({length:16000}, (_,i) => ({start:i,end:i+1,text:'Великий фрагмент субтитрів '.repeat(3)+i}));
  const result = generationSource(track);
  expect(result[0]).toEqual(track[0]);
  expect(result[result.length-1]).toEqual(track[track.length-1]);
  expect(new Blob([JSON.stringify(result)]).size).toBeLessThan(1024*1024);
  expect(result.length).toBeGreaterThanOrEqual(90);
});

it('accepts seconds, minutes and hours and rejects invalid fields', () => {
  const track = [{start:3661,end:3662,text:'One line.'}];
  for (const start of ['3661','61:01','1:01:01']) {
    expect(selectRange(track,3700,start,'1:01:02')).toEqual({clip:track});
  }
  expect(selectRange(track,3700,'0:61:01','1:01:02')).toEqual({error:'timeFormat'});
});
