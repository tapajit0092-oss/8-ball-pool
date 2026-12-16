export function initialGameState() {
  return {
    currentPlayer: 0, groups: [null, null], tableOpen: true,
    breakShot: true, ballInHand: false, ballInHandPlaced: false, gameOver: false, winner: null,
    shotNumber: 0, message: 'Player 1 breaks. Aim and pull back to shoot.',
    lastFoul: null
  };
}
const groupOf = kind => kind === 'solid' ? 'solids' : kind === 'stripe' ? 'stripes' : null;
export function getRemainingGroupBallIds(balls, group) {
  const kind = group === 'solids' ? 'solid' : group === 'stripes' ? 'stripe' : null;
  if (!kind) return [];
  return balls
    .filter(ball => ball.active && ball.kind === kind)
    .map(ball => ball.id)
    .sort((a, b) => a - b);
}

export function evaluateShot(state, report, remaining, remainingBefore = remaining) {
  if (state.gameOver) return state;
  const player = state.currentPlayer, opponent = 1 - player;
  const pocketed = report.pocketed || [];
  const cueScratch = pocketed.some(b => b.id === 0);
  const eightPotted = pocketed.some(b => b.id === 8);
  const objectPotted = pocketed.filter(b => b.id !== 0);
  const firstObject = report.firstObject;
  const ownGroup = state.groups[player];
  const wrongFirst = !!firstObject && (firstObject === 'eight' ? (state.tableOpen || (ownGroup && remainingBefore[ownGroup] > 0)) : (ownGroup && groupOf(firstObject) !== ownGroup));
  const noContact = !firstObject;
  const noRailOrPot = !!firstObject && report.railHits === 0 && objectPotted.length === 0;
  let foul = cueScratch || wrongFirst || noContact || noRailOrPot;
  let reason = cueScratch ? 'Cue ball pocketed' : wrongFirst ? 'Wrong first contact' : noContact ? 'No object ball hit' : noRailOrPot ? 'No rail or ball pocketed after contact' : null;

  if (state.breakShot) {
    // Simplified legal break: any object ball pocketed or at least four cushion contacts.
    const legalBreak = objectPotted.length > 0 || report.railHits >= 4;
    if (!legalBreak && !cueScratch) { foul = true; reason = 'Illegal break'; }
  }

  if (eightPotted) {
    const cleared = ownGroup && remainingBefore[ownGroup] === 0;
    const wins = cleared && !cueScratch && !wrongFirst && !state.breakShot;
    return { ...state, gameOver: true, winner: wins ? player : opponent,
      ballInHand: false, ballInHandPlaced: false, lastFoul: wins ? null : (cueScratch ? 'Cue scratch on 8-ball' : '8-ball potted too early'),
      message: wins ? `Player ${player + 1} wins!` : `Player ${opponent + 1} wins! 8-ball foul.` };
  }

  // Assign groups only after a legal, non-break shot pockets a numbered object ball.
  let groups = [...state.groups], tableOpen = state.tableOpen;
  if (!state.breakShot && !foul && tableOpen && objectPotted.length) {
    const firstGroup = groupOf(objectPotted[0].kind);
    if (firstGroup) {
      groups[player] = firstGroup;
      groups[opponent] = firstGroup === 'solids' ? 'stripes' : 'solids';
      tableOpen = false;
    }
  }
  const assigned = groups[player];
  const ownPotted = objectPotted.some(b => groupOf(b.kind) === assigned);
  const opponentPottedOnly = objectPotted.length > 0 && assigned && !ownPotted;
  const retainTurn = !foul && (state.breakShot ? objectPotted.length > 0 : ownPotted);
  const nextPlayer = foul || !retainTurn ? opponent : player;
  const message = foul
    ? `Foul: ${reason}. Player ${nextPlayer + 1} has ball in hand.`
    : retainTurn ? `Player ${player + 1} continues.`
    : `Player ${nextPlayer + 1}'s turn.`;
  return {
    ...state, currentPlayer: nextPlayer, groups, tableOpen,
    breakShot: false, ballInHand: foul, ballInHandPlaced: false, lastFoul: reason,
    shotNumber: state.shotNumber + 1, message
  };
}
