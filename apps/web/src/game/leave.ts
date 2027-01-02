/**
 * What the Leave question tells the player. While a round is live, leaving forfeits it (a loss, and the other
 * player wins). Once the round has ended there is nothing left to forfeit: the server counts nothing more
 * either (decision 60), so the question only says what will happen.
 */
export function leaveMessage(roundOver: boolean): string {
    return roundOver ? "The game is over. You will go back to the start." : "Leaving counts as a loss.";
}
