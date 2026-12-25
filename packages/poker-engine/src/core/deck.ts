import { Card } from "./card";
import type { Rng } from "./rng";

/** A 52-card deck using an Int32Array and unbiased Fisher-Yates shuffle. */
export class Deck {
  private readonly cards = new Int32Array(52);
  private readonly rng: Rng;
  private size = 52;

  constructor(rng: Rng) {
    this.rng = rng;
    this.reset();
  }

  reset(): void {
    for (let i = 0; i < 52; i++) {
      this.cards[i] = i;
    }
    this.size = 52;
  }

  /** Unbiased Fisher-Yates shuffle of the remaining cards. */
  shuffle(): void {
    for (let i = this.size - 1; i > 0; i--) {
      const j = this.rng.nextInt(i + 1);
      const t = this.cards[i];
      this.cards[i] = this.cards[j];
      this.cards[j] = t;
    }
  }

  deal(): Card {
    if (this.size === 0) {
      throw new Error("Deck is empty");
    }
    return Card.of(this.cards[--this.size]);
  }

  remaining(): number {
    return this.size;
  }
}
