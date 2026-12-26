import { useEffect, useState } from 'react';
import { LessonResponse, LessonService } from '../../../services/LessonService';

/** The saved lessons of the teacher: asked for only when a form needs them. */
export function useMyLessons(needed: boolean) {
  const [lessons, setLessons] = useState<LessonResponse[] | null>(null);
  useEffect(() => {
    if (!needed) return undefined;
    let current = true;
    LessonService.getMyLessons().then(list => list, () => []).then(list => { if (current) setLessons(list); });
    return () => { current = false; };
  }, [needed]);
  return { lessons: lessons ?? [], loading: needed && !lessons };
}
