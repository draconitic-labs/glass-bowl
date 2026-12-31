# The file of a draw

A draw is one plain text file in UTF-8, with a line feed at the end of every line. It has up to three parts, in this order. The register publishes the first two. The third belongs to whoever ran the draw.

## 1. What is sealed

```
glass-bowl 1
title Riverside School, autumn 2027
round 35312345
tickets family
waiting groups
group A Brother or sister here
group B Child of staff
list 40 Kindergarten
stage all A
stage 10% B
stage all *
entries 312
<312 lines, one SHA-256 each, in order>
```

| Line | Meaning |
| --- | --- |
| `round` | The round of [drand's quicknet](https://docs.drand.love/) that decides the draw. Round 1 was at 1692803367 in Unix time, and there is one every 3 seconds. |
| `tickets` | `family`: entries with the same code share a ticket. `each`: every entry has its own. |
| `waiting` | `groups`: waiting lists go by the first stage that is for the entry, and then by ticket. `tickets`: by ticket only. |
| `slips` | The most slips any entry has. Left out when that is 1. |
| `group` | A capital letter and what it stands for. |
| `list` | Seats, then a name. Lists are filled in the order they appear in. |
| `stage` | How many of the seats that are left, then who for. It belongs to the list above it. |

A share is `all`, a number, or a percentage: `25%` to the nearest seat, `25%+` rounded up, `25%-` rounded down. Who is `*` for everyone still waiting, letters for anyone in at least one of those groups, or `placed` for anyone whose code already has a place on an earlier list.

The fingerprint of a draw is the SHA-256 of this part, up to and including the last line feed.

Each entry is the SHA-256, in lower-case hexadecimal, of

```
entry CODE CHILD LIST GROUPS SLIPS
```

`CODE` is 16 characters from `0123456789ABCDEFGHJKMNPQRSTVWXYZ`, 80 random bits. `CHILD` counts from 1 within a code. `LIST` counts from 1. `GROUPS` is letters in alphabetical order, or `-`.

## 2. The result

```
result
random <the round's number, 64 hexadecimal digits>
signature <its signature, 96 hexadecimal digits>
cuts 1 all 1f3a... 09bc...
offers 1 40
waiting 1 <entries, first in line first>
```

The last three lines repeat for each list. `cuts` has one mark for each stage: the last ticket that got in, `all` when everyone the stage was for got in, or `none` when no seats were left.

An entry's ticket is the lowest of these SHA-256 hashes, with J from 1 to the number of slips:

```
ticket FINGERPRINT RANDOM CODE CHILD J
```

`CHILD` is 0 when `tickets` is `family`. An entry gets a place at the first stage that is for it and whose mark isn't below its ticket.

## 3. The entries

```
open
CODE CHILD LIST GROUPS SLIPS
```

One line for each entry. With this part, `bowl-check` can go over the whole draw.

## Raffles

In a raffle the number on the ticket is the code, with zeros in front to make 16 digits. There is one list, named `Tickets 1 to 480` after the first and the last number, with one seat for each prize. The first prize goes to the lowest ticket, the second to the next, and so on. Numbers nobody bought have no entry.

None of it is secret, so the register keeps only the first part and the page of the draw works out the rest.

## Giveaways

A giveaway has one list, named `Entrants`, with one seat for each winner. The draw has a key of its own, written like a code. An entrant's code comes from the key and the name:

```
name KEY NAME
```

Take the SHA-256 of that line without a line feed. Each of the first 16 bytes gives one character of the code: its lowest five bits, counted into `0123456789ABCDEFGHJKMNPQRSTVWXYZ`.

`NAME` is in Unicode's NFKC form and in lower case, without invisible format characters (category Cf), with curly apostrophes (U+2018, U+2019 and U+02BC) as straight ones, with each run of spaces as one space, none at the ends, and no `@` at the start. `CHILD` is always 1. `SLIPS` is how many times the name entered.

The page of the draw reads the key from its own address, after the `#`: `#k=KEY`. Each winner's name can follow as `&w=NAME`. A browser never sends that part, and the page checks each name against the sealed list.

## Ticket holders

A raffle that is drawn some other way, from stubs or by a state lottery's number, can still seal who holds each ticket. That is a file of its own kind, and it has no result:

```
glass-bowl-holders 1
title Parish car raffle
round 35312345
numbers 1 480
<480 lines, one for each number, in order>
```

`round` gives the time set for the draw, counted as above. Its number isn't used. A number that nobody bought has a `-`. Every other line is the SHA-256 of

```
holder KEY NUMBER NAME
```

`KEY` is written like a code, and there is one for the whole list. `NAME` is in Unicode's NFKD form and in lower case, with everything taken out but letters (categories L) and numbers (categories N). Each number has one line, so it can't have two holders. To check that number 44 of list 8 belongs to Zoë O'Neil, compare its line with

```console
$ printf 'holder A0MKV15Z3Y86MKXX 44 zoeoneil' | sha256sum
```

The page of the list reads the key and the winners from its own address: `#k=KEY&w=44 Zoë O’Neil`. A `w` with only a number is a ticket whose holder isn't named.
