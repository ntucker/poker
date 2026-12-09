import { router } from 'expo-router';

// Every navigation runs in a transition, so a screen that suspends keeps the
// last one on screen instead of flashing a fallback. This must run before the
// router loads: set later, the first page can hang while hydrating.
router.setTransitionMode('always');
