const VALID_TRANSITIONS = {
  Applied: ['Screening', 'Rejected'],
  Screening: ['Interview', 'Rejected'],
  Interview: ['Offer', 'Rejected'],
  Offer: ['Hired', 'Rejected'],
  Hired: [],
  Rejected: []
};

const STAGES = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];

function isValidTransition(currentStage, newStage) {
  if (!VALID_TRANSITIONS[currentStage]) {
    return false;
  }
  return VALID_TRANSITIONS[currentStage].includes(newStage);
}

function getValidTransitions(currentStage) {
  return VALID_TRANSITIONS[currentStage] || [];
}

module.exports = {
  VALID_TRANSITIONS,
  STAGES,
  isValidTransition,
  getValidTransitions
};
