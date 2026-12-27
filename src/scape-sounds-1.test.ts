import { expect, it } from 'vitest';
import { checkSounds } from './scape-testing';

it('geluiden zijn heel, even hard en luisteren naar elke knop (deel 1 van 3)', () => {
  checkSounds(0, 3);
  expect.hasAssertions();
}, 60000);
