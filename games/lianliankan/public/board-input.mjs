// Jump over empty cells, but never wrap at the left or right edge of a row.
export function adjacentFruit(board, cols, index, key) {
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[key];
  if (!delta || index < 0 || index >= board.length) return -1;
  for (let i=index+delta; i>=0 && i<board.length; i+=delta) {
    if ((key==='ArrowLeft' || key==='ArrowRight') && Math.floor(i/cols)!==Math.floor(index/cols)) break;
    if (board[i]) return i;
  }
  return -1;
}
