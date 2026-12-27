import React from 'react';
import { useTeacherCopy } from '../../../locales/teacher';
import { CEFR_LEVELS } from '../../GroupsPage/classes.logic';
import base from '../../GroupsPage/GroupsPage.module.css';

export function LevelField({ name, value, onChange }: { name: string; value: string; onChange: (level: string) => void }) {
  const t = useTeacherCopy();
  return (
    <fieldset className={base.levels}>
      <legend>{t.level}</legend>
      {CEFR_LEVELS.map(level => (
        <label key={level}>
          <input type="radio" name={name} value={level} checked={value === level} onChange={() => onChange(level)} />
          <span>{level}</span>
        </label>
      ))}
    </fieldset>
  );
}
