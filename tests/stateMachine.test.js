const { isValidTransition, getValidTransitions, STAGES } = require('../src/services/stateMachine');

describe('Application Stage State Machine', () => {
  describe('Valid Linear Transitions', () => {
    test('Applied -> Screening is valid', () => {
      expect(isValidTransition('Applied', 'Screening')).toBe(true);
    });

    test('Screening -> Interview is valid', () => {
      expect(isValidTransition('Screening', 'Interview')).toBe(true);
    });

    test('Interview -> Offer is valid', () => {
      expect(isValidTransition('Interview', 'Offer')).toBe(true);
    });

    test('Offer -> Hired is valid', () => {
      expect(isValidTransition('Offer', 'Hired')).toBe(true);
    });
  });

  describe('Valid Global Rejection Transitions', () => {
    test('Applied -> Rejected is valid', () => {
      expect(isValidTransition('Applied', 'Rejected')).toBe(true);
    });

    test('Screening -> Rejected is valid', () => {
      expect(isValidTransition('Screening', 'Rejected')).toBe(true);
    });

    test('Interview -> Rejected is valid', () => {
      expect(isValidTransition('Interview', 'Rejected')).toBe(true);
    });

    test('Offer -> Rejected is valid', () => {
      expect(isValidTransition('Offer', 'Rejected')).toBe(true);
    });
  });

  describe('Invalid Transitions', () => {
    test('Skipping stages (Applied -> Offer) is invalid', () => {
      expect(isValidTransition('Applied', 'Offer')).toBe(false);
    });

    test('Skipping stages (Applied -> Hired) is invalid', () => {
      expect(isValidTransition('Applied', 'Hired')).toBe(false);
    });

    test('Backward transition (Interview -> Screening) is invalid', () => {
      expect(isValidTransition('Interview', 'Screening')).toBe(false);
    });

    test('Backward transition (Offer -> Applied) is invalid', () => {
      expect(isValidTransition('Offer', 'Applied')).toBe(false);
    });

    test('Transition from terminal state Hired is invalid', () => {
      expect(isValidTransition('Hired', 'Applied')).toBe(false);
      expect(isValidTransition('Hired', 'Rejected')).toBe(false);
      expect(isValidTransition('Hired', 'Offer')).toBe(false);
    });

    test('Transition from terminal state Rejected is invalid', () => {
      expect(isValidTransition('Rejected', 'Applied')).toBe(false);
      expect(isValidTransition('Rejected', 'Screening')).toBe(false);
      expect(isValidTransition('Rejected', 'Hired')).toBe(false);
    });

    test('Unknown stage is invalid', () => {
      expect(isValidTransition('NonExistent', 'Applied')).toBe(false);
      expect(isValidTransition('Applied', 'NonExistent')).toBe(false);
    });
  });

  describe('getValidTransitions helper', () => {
    test('returns correct next stages for Applied', () => {
      expect(getValidTransitions('Applied')).toEqual(['Screening', 'Rejected']);
    });

    test('returns empty array for terminal states', () => {
      expect(getValidTransitions('Hired')).toEqual([]);
      expect(getValidTransitions('Rejected')).toEqual([]);
    });
  });
});
