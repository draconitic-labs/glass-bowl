# Glass Bowl

A school has 40 places and 312 applications. It draws lots, sends the letters, and every family that lost has to take its word for it.

With Glass Bowl, the list is sealed before the number that decides the draw exists. Afterwards each family checks its own result with its own code, and sees nobody else's. Names never leave the school's computer.

[Run a draw](https://draconitic.com/glass-bowl/run/) or [look at a finished one](https://draconitic.com/glass-bowl/draw/?n=1#F3ZW67W0Z645AYAE). A [raffle](https://draconitic.com/glass-bowl/raffle/) is simpler, because its tickets already have numbers: set how many there are, the prizes and the time, and [the winners come out](https://draconitic.com/glass-bowl/draw/?n=3) on a page that everyone can open.

For a [giveaway](https://draconitic.com/glass-bowl/giveaway/), paste the names and post the link. Anyone can type a name to see that it's in before the draw, and [the page of the result](https://draconitic.com/glass-bowl/draw/?n=4#k=NBKAK95H3C1EARC2&w=%40kit&w=%40ivo&w=%40jun_park) checks each winner that is named.

A raffle that has to be drawn from its stubs, or by a state lottery's number, can [seal who holds each ticket](https://draconitic.com/glass-bowl/holders/) before the draw. Then [nobody can make up a winner after it](https://draconitic.com/glass-bowl/draw/?n=8#k=A0MKV15Z3Y86MKXX&w=44+Zo%C3%AB+O%E2%80%99Neil&w=17+Hana+Petrov).

## How a draw goes

1. **Seal.** The organiser pastes the entries into a web page, sets the seats and says who goes first. The page gives every family a random code. A public register gets the rule, the time of the draw and one SHA-256 hash for each entry.
2. **Send the codes.** Before the draw, a family's code shows it its own entry: the list and the groups it was put in, or that it isn't there.
3. **Draw.** The number is a round of [drand](https://docs.drand.love/), chosen when the list was sealed. The code and the number together give each family a ticket.
4. **Check.** For every step of the rule, the last ticket that got in is published. A ticket at or below that mark has a place.

Steps can cover most admission policies: brothers and sisters first, up to 10% for children of staff, a quarter of the seats left for one group, then everyone still waiting. With one ticket for each family, twins get in together.

## What is proved

The rule and its check are written in Lean 4, in [`lean/GlassBowl.lean`](lean/GlassBowl.lean).

- **`checkAll_sound`:** if one pass over the entries finds every entry on the right side of the marks, then the places are exactly those the rule gives, on every list.
- **`only_one`:** two results that both pass the check give the same places.
- **`fits_exists`:** every step has a mark that passes, so every draw has a result.
- **`same_chance`:** two families whose children are on the same lists in the same groups have the same chance. If they trade tickets, they trade results, and nothing else changes.
- **`order_free`:** the order of the list makes no difference.
- **`nobody_jumps`:** if a step is for you and doesn't take you, everybody it does take has a lower ticket.
- **`no_seat_wasted`:** if someone at a step is left without a place, its seats are full.

The web page is JavaScript and isn't proved. The tests run it against the Lean checker on 1,500 random draws.

## What it can't show

- That a child was put in the right group, or wasn't left off the list. Families can see that before the draw, and the number of entries is public.
- That this was the only list, if the codes go out after the draw. Someone could seal ten and show the one they like.
- What the law says about your draw.

It also relies on SHA-256, and on more than half of drand's operators not working together to learn a number early.

## Check a whole draw yourself

The organiser can give an observer a file with every code, group and ticket, and no names. You need [Lean's elan](https://lean-lang.org/install/).

```console
$ cd lean && lake build
$ .lake/build/bin/bowl-check ../examples/draw-1.txt
Yes. 18 entries, 9 places, and every one is where the rule puts it.
Sealed list: 3e93c35a5daa87d161ecbdbd11c7ef3e5bcb7665bd5170d3abd490c000555497
Random number: d6fb904f0997eb6bcd324964c2f23007dc93b80d7fd05033ba8fc9ade50d1c72 (drand quicknet, round 35299672)
```

On the page of the draw, **Check the observer's file** does the same thing in a browser, and prints a [certificate](https://draconitic.com/glass-bowl/charter-schools/) for whoever watched the draw to sign.

The checker works out the fingerprint, the tickets and the places itself. It reads the random number from the file, so compare that with the round at `https://api.drand.sh/52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971/public/ROUND`. The page of a draw does this for you, signature included.

[`FORMAT.md`](FORMAT.md) describes the file, line by line, for anyone who wants to write another checker.

To see that a list was sealed before its draw without trusting the register, download the list and its timestamp from the draw's page and run [`ots verify`](https://github.com/opentimestamps/opentimestamps-client). Bitcoin takes a few hours to confirm one.

## What's here

| Folder | |
| --- | --- |
| `lean` | The rule, the proofs and `bowl-check` |
| `web` | The pages, and the same rule in JavaScript. `npm install`, then `node build.mjs` and `npm test` |
| `register` | The public register, a Cloudflare Worker with a D1 database |
| `examples` | A finished draw with made-up children |

Licensed under [Apache 2.0](LICENSE).
