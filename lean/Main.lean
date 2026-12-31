import GlassBowl
import Sha256
import Std.Data.HashMap

/-!
Reads the file that the person who ran a draw keeps, and says whether the draw followed its own
rule. Whether the cut-offs are right comes from `GlassBowl.checkAll`, which
`GlassBowl.checkAll_sound` is about. The layout of the file is in ../FORMAT.md.
-/

open GlassBowl

structure Line where
  code : String
  child : String
  list : Nat
  groups : String
  slips : Nat

structure Sheet' where
  seats : Nat
  name : String
  stages : List Stage := []

structure File where
  sealed_ : String := ""
  shared : Bool := true
  byGroup : Bool := true
  round : Nat := 0
  sheets : Array Sheet' := #[]
  count : Nat := 0
  leaves : Array String := #[]
  random : String := ""
  cuts : Array (List Nat) := #[]
  offers : Array Nat := #[]
  waiting : Array (List String) := #[]
  lines : Array Line := #[]

abbrev M := ExceptT String IO

def need (o : Option α) (why : String) : M α := match o with | some a => pure a | none => throw why

def words (s : String) : List String := (s.splitOn " ").filter (· ≠ "")

/-- A group is written as one capital letter, and is held as that letter's number. -/
def letters (s : String) : List Nat := if s = "-" then [] else s.toList.map (·.toNat)

def readShare (s : String) : Option Share :=
  if s = "all" then some .all
  else if s.endsWith "%+" then (s.dropEnd 2).toString.toNat?.map (.percent · 99)
  else if s.endsWith "%-" then (s.dropEnd 2).toString.toNat?.map (.percent · 0)
  else if s.endsWith "%" then (s.dropEnd 1).toString.toNat?.map (.percent · 50)
  else s.toNat?.map .count

def readWho (s : String) : Who :=
  if s = "*" then .everyone else if s = "placed" then .placed else .groups (letters s)

def digit (c : Char) : Option Nat :=
  if '0' ≤ c ∧ c ≤ '9' then some (c.toNat - 48) else if 'a' ≤ c ∧ c ≤ 'f' then some (c.toNat - 87) else none

def readHex (s : String) : Option Nat :=
  if s.length = 64 then s.toList.foldlM (fun n c => (digit c).map (n * 16 + ·)) 0 else none

/-- A cut-off is written as the last ticket that got in. -/
def readCut (s : String) : Option Nat :=
  if s = "all" then some (2 ^ 256) else if s = "none" then some 0 else (readHex s).map (· + 1)

def parse (text : String) : M File := do
  let all := (text.splitOn "\n").toArray
  if all[0]? ≠ some "glass-bowl 1" then throw "the first line should be: glass-bowl 1"
  let mut f : File := {}
  let mut i := 1
  -- The sealed part.
  while f.count = 0 && i < all.size do
    let l := all[i]!
    match words l with
    | "title" :: _ | "group" :: _ | "slips" :: _ => pure ()
    | ["round", n] => f := { f with round := ← need n.toNat? "can't read the round" }
    | ["tickets", k] => f := { f with shared := k = "family" }
    | ["waiting", k] => f := { f with byGroup := k = "groups" }
    | "list" :: n :: name =>
      let seats ← need n.toNat? s!"can't read the seats in: {l}"
      f := { f with sheets := f.sheets.push { seats, name := " ".intercalate name } }
    | ["stage", share, who] =>
      if f.sheets.isEmpty then throw "a stage comes before any list"
      let st : Stage := ⟨readWho who, ← need (readShare share) s!"can't read: {l}"⟩
      f := { f with sheets := f.sheets.modify (f.sheets.size - 1) fun s => { s with stages := s.stages ++ [st] } }
    | ["entries", n] => f := { f with count := ← need n.toNat? "can't read the number of entries" }
    | _ => throw s!"can't read line {i + 1}: {l}"
    i := i + 1
  if f.count = 0 then throw "there are no entries"
  if all.size < i + f.count then throw "the list of sealed entries is cut short"
  f := { f with leaves := all.extract i (i + f.count) }
  i := i + f.count
  f := { f with sealed_ := "\n".intercalate (all.extract 0 i).toList ++ "\n" }
  -- The result, and the entries themselves.
  while i < all.size do
    let l := all[i]!
    match words l with
    | [] | ["result"] | "signature" :: _ | ["open"] => pure ()
    | ["random", r] => f := { f with random := r }
    | "cuts" :: _ :: cs => f := { f with cuts := f.cuts.push (← cs.mapM fun c => need (readCut c) s!"can't read: {l}") }
    | ["offers", _, n] => f := { f with offers := f.offers.push (← need n.toNat? s!"can't read: {l}") }
    | "waiting" :: _ :: ws => f := { f with waiting := f.waiting.push ws }
    | [code, child, list, groups, slips] =>
      f := { f with lines := f.lines.push { code, child, groups,
                                            list := ← need list.toNat? s!"can't read: {l}",
                                            slips := ← need slips.toNat? s!"can't read: {l}" } }
    | _ => throw s!"can't read line {i + 1}: {l}"
    i := i + 1
  return f

def leaf (l : Line) : String :=
  Sha256.hex (Sha256.ofString s!"entry {l.code} {l.child} {l.list} {l.groups} {l.slips}")

/-- The lowest of the numbers that belong to an entry's slips. -/
def ticket (print random : String) (shared : Bool) (l : Line) : Nat :=
  let one := fun (j : Nat) =>
    Sha256.ofString s!"ticket {print} {random} {l.code} {if shared then "0" else l.child} {j}"
  (List.range (l.slips - 1)).foldl (fun m j => min m (one (j + 2))) (one 1)

/-- Where somebody waits: by the first stage that is for them and then by ticket, or by ticket. -/
def place (byGroup : Bool) (inn : List Nat) (sts : List Stage) (e : Entry) : Nat :=
  if byGroup then sts.findIdx (·.takes inn e) else 0

def run (path : String) : M Unit := do
  let f ← parse (← IO.FS.readFile path)
  if f.lines.size ≠ f.count then throw s!"{f.count} entries were sealed and {f.lines.size} are open"
  let leaves := f.lines.map leaf
  let sorted := leaves.toList.mergeSort (· ≤ ·)
  if sorted ≠ f.leaves.toList then throw "the open entries aren't the ones that were sealed"
  if (sorted.zip (sorted.drop 1)).any fun (a, b) => a == b then throw "an entry is there twice"
  let n := f.sheets.size
  if f.cuts.size ≠ n || f.offers.size ≠ n || f.waiting.size ≠ n then throw "a list has no result"
  let print := Sha256.hex (Sha256.ofString f.sealed_)
  let mut number : Std.HashMap String Nat := {}
  for l in f.lines do number := number.insertIfNew l.code number.size
  let mut rows : Array (Array (Entry × String)) := Array.replicate n #[]
  for l in f.lines, h in leaves do
    if l.list = 0 || l.list > n then throw s!"there is no list {l.list}"
    if l.slips = 0 then throw "an entry has no slip"
    let e : Entry := ⟨number[l.code]!, letters l.groups, ticket print f.random f.shared l⟩
    rows := rows.modify (l.list - 1) (·.push (e, h))
  let mut sheets : List Sheet := []
  for s in f.sheets, cs in f.cuts, r in rows do
    if s.stages.length ≠ cs.length then throw s!"{s.name}: a stage has no cut-off"
    sheets := sheets ++ [⟨s.seats, s.stages.zip cs, (r.map (·.1)).toList⟩]
  if !checkAll [] sheets then throw "No. The cut-offs aren't the ones the rule gives."
  let results := ownAll [] sheets
  let inn := (sheets.zip results).flatMap fun (s, r) =>
    (s.entries.zip r).filterMap fun (e, w) => w.map fun _ => e.family
  let mut offered := 0
  for s in f.sheets, r in rows, w in results, k in f.offers, q in f.waiting do
    let got := w.countP (·.isSome)
    if got ≠ k then throw s!"No. {s.name} has {k} offers and the rule gives {got}."
    offered := offered + got
    let left := (r.toList.zip w).filterMap fun ((e, h), o) =>
      if o.isSome then none else some (place f.byGroup inn s.stages e, e.ticket, h)
    let line := left.mergeSort fun (a, t, h) (b, u, g) =>
      a < b || (a == b && (t < u || (t == u && h ≤ g)))
    if line.map (·.2.2) ≠ q then throw s!"No. The waiting list for {s.name} isn't in the rule's order."
  IO.println s!"Yes. {f.count} entries, {offered} places, and every one is where the rule puts it."
  IO.println s!"Sealed list: {print}"
  IO.println s!"Random number: {f.random} (drand quicknet, round {f.round})"

def main (args : List String) : IO UInt32 := do
  let [path] := args | IO.eprintln "usage: bowl-check FILE"; return 2
  match ← (run path).run with
  | .ok _ => return 0
  | .error why => IO.eprintln why; return 1
