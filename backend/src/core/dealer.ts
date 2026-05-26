const SUITS = ['s', 'h', 'd', 'c'] as const;
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;

export type Card = string;

export class Dealer {
  private deck: Card[] = [];

  constructor() {
    this.resetDeck();
  }

  public resetDeck(): void {
    this.deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        this.deck.push(`${rank}${suit}`);
      }
    }
  }

  public shuffle(): void {
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
  }

  public dealCard(): Card {
    if (this.deck.length === 0) {
      throw new Error("덱에 카드가 없습니다!");
    }
    return this.deck.shift()!;
  }

  public dealNewHand(activeSeats: number[]) {
    this.resetDeck();
    this.shuffle();

    const playerCards: Record<number, Card[]> = {};
    for (const seat of activeSeats) {
      playerCards[seat] = [];
    }

    for (let round = 0; round < 2; round++) {
      for (const seat of activeSeats) {
        playerCards[seat].push(this.dealCard());
      }
    }

    this.dealCard();
    const flop = [this.dealCard(), this.dealCard(), this.dealCard()];

    this.dealCard();
    const turn = this.dealCard();

    this.dealCard();
    const river = this.dealCard();

    return {
      playerCards,
      burnAndBoard: { flop, turn, river }
    };
  }
}
