/-!
# Drawing lots by a written rule

Everybody in a draw has a ticket, which is a number. A list, such as one school year, has seats and
stages. A stage says who it is for and how many of the seats that are left it may fill, and it fills
them from the lowest ticket up. This file says what that means, and proves that a few cut-off
numbers are enough to check a whole draw: each person compares their own ticket with the cut-offs,
and one pass over the entries shows that the cut-offs are the right ones.
-/

namespace GlassBowl

/-- One child on one list. Brothers and sisters share a `family`. -/
structure Entry where
  family : Nat
  groups : List Nat
  ticket : Nat
deriving Repr, DecidableEq

/-- Who a stage is for. -/
inductive Who where
  /-- Everybody who is still waiting. -/
  | everyone
  /-- Those in at least one of these groups. -/
  | groups (gs : List Nat)
  /-- Those whose family already has a place on an earlier list. -/
  | placed
deriving Repr, DecidableEq

/-- How many of the seats that are left a stage may fill. -/
inductive Share where
  | all
  | count (n : Nat)
  /-- `percent p r` is `p` in every hundred. `r` is 0 to round down, 50 to the nearest, 99 up. -/
  | percent (p r : Nat)
deriving Repr, DecidableEq

structure Stage where
  who : Who
  share : Share
deriving Repr, DecidableEq

/-- Is the stage for this entry? `inn` lists the families that already have a place. -/
def Stage.takes (st : Stage) (inn : List Nat) (e : Entry) : Bool :=
  match st.who with
  | .everyone => true
  | .groups gs => gs.any (e.groups.contains ·)
  | .placed => inn.contains e.family

def Stage.seats (st : Stage) (left : Nat) : Nat :=
  match st.share with
  | .all => left
  | .count n => min n left
  | .percent p r => min ((left * p + r) / 100) left

/-- How many of `W` have a ticket lower than `t`. -/
def ahead (W : List Entry) (t : Nat) : Nat := W.countP (·.ticket < t)

/-! ### The rule -/

/-- With `q` seats for the people in `W`, you get one when fewer than `q` of them are ahead of you.
People who share a ticket get in together. -/
def gets (W : List Entry) (q : Nat) (e : Entry) : Bool := ahead W e.ticket < q

/-- Which stage gives `e` a place, if any does. -/
def rule (inn : List Nat) : List Stage → Nat → List Entry → Entry → Option Nat
  | [], _, _, _ => none
  | st :: rest, left, W, e =>
    let mine := W.filter (st.takes inn)
    let win := fun x => st.takes inn x && gets mine (st.seats left) x
    if win e then some 0
    else (rule inn rest (left - W.countP win) (W.filter (!win ·)) e).map (· + 1)

/-! ### The cut-offs -/

/-- What one person needs to check their own result: at each stage that is for them, is their ticket
below the cut-off? It looks at nobody else's entry. -/
def own (inn : List Nat) : List (Stage × Nat) → Entry → Option Nat
  | [], _ => none
  | (st, c) :: rest, e =>
    if st.takes inn e && e.ticket < c then some 0 else (own inn rest e).map (· + 1)

/-- The highest ticket below `c`. -/
def top (W : List Entry) (c : Nat) : Nat :=
  W.foldl (fun m e => if e.ticket < c then max m e.ticket else m) 0

/-- Does the cut-off `c` fill `q` seats from `W`, and no more? One pass to count and one for the
highest ticket that got in. -/
def fits (W : List Entry) (q c : Nat) : Bool :=
  let k := ahead W c
  (q ≤ k || k == W.length) && (k == 0 || ahead W (top W c) < q)

/-- One pass over the entries for each stage. -/
def check (inn : List Nat) : List (Stage × Nat) → Nat → List Entry → Bool
  | [], _, _ => true
  | (st, c) :: rest, left, W =>
    let mine := W.filter (st.takes inn)
    let win := fun x => st.takes inn x && x.ticket < c
    fits mine (st.seats left) c
      && check inn rest (left - W.countP win) (W.filter (!win ·))

theorem ahead_mono (W : List Entry) {s t : Nat} (h : s ≤ t) : ahead W s ≤ ahead W t := by
  apply List.countP_mono_left
  intro e _ he
  simp only [decide_eq_true_eq] at he ⊢
  omega

private theorem le_top_aux (c : Nat) (W : List Entry) (m : Nat) :
    m ≤ W.foldl (fun m e => if e.ticket < c then max m e.ticket else m) m ∧
    ∀ e ∈ W, e.ticket < c →
      e.ticket ≤ W.foldl (fun m e => if e.ticket < c then max m e.ticket else m) m := by
  induction W generalizing m with
  | nil => simp
  | cons a W ih =>
    simp only [List.foldl_cons, List.mem_cons]
    have h := ih (if a.ticket < c then max m a.ticket else m)
    have hm : m ≤ if a.ticket < c then max m a.ticket else m := by split <;> omega
    refine ⟨Nat.le_trans hm h.1, ?_⟩
    rintro e (rfl | he) hc
    · refine Nat.le_trans ?_ h.1
      rw [ite_eq_left hc]; omega
    · exact h.2 e he hc

theorem le_top {W : List Entry} {c : Nat} {e : Entry} (he : e ∈ W) (hc : e.ticket < c) :
    e.ticket ≤ top W c := (le_top_aux c W 0).2 e he hc

/-- A cut-off that fits splits the people exactly as the rule does. -/
theorem fits_iff {W : List Entry} {q c : Nat} (h : fits W q c = true) {e : Entry} (he : e ∈ W) :
    e.ticket < c ↔ gets W q e = true := by
  simp only [fits, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, beq_iff_eq] at h
  obtain ⟨h1, h2⟩ := h
  simp only [gets, decide_eq_true_eq]
  constructor
  · intro hc
    have hpos : 0 < ahead W c := List.countP_pos_iff.2 ⟨e, he, by simpa using hc⟩
    rcases h2 with h2 | h2
    · omega
    · exact Nat.lt_of_le_of_lt (ahead_mono W (le_top he hc)) h2
  · intro hq
    apply Decidable.byContradiction
    intro hc
    have hle : ahead W c ≤ ahead W e.ticket := ahead_mono W (by omega)
    rcases h1 with h1 | h1
    · omega
    · have := (List.countP_eq_length.1 h1) e he
      simp only [decide_eq_true_eq] at this
      exact hc this

/-- **One pass is enough.** If the check says yes, comparing your own ticket with the cut-offs gives
everyone exactly what the rule gives them. -/
theorem check_sound (inn : List Nat) (rows : List (Stage × Nat)) (left : Nat) (W : List Entry)
    (h : check inn rows left W = true) :
    ∀ e ∈ W, own inn rows e = rule inn (rows.map (·.1)) left W e := by
  induction rows generalizing left W with
  | nil => simp [own, rule]
  | cons r rows ih =>
    obtain ⟨st, c⟩ := r
    simp only [check, Bool.and_eq_true] at h
    obtain ⟨hf, hr⟩ := h
    have key : ∀ x ∈ W, (st.takes inn x && decide (x.ticket < c)) =
        (st.takes inn x && gets (W.filter (st.takes inn)) (st.seats left) x) := by
      intro x hx
      cases ht : st.takes inn x with
      | false => simp
      | true =>
        have hm : x ∈ W.filter (st.takes inn) := List.mem_filter.2 ⟨hx, ht⟩
        have := fits_iff hf hm
        simp only [Bool.true_and]
        exact Bool.eq_iff_iff.2 (by simpa using this)
    intro e he
    simp only [own, rule, List.map_cons]
    rw [key e he]
    split
    · rfl
    · rename_i hn
      have hcount : W.countP (fun x => st.takes inn x && decide (x.ticket < c)) =
          W.countP (fun x => st.takes inn x && gets (W.filter (st.takes inn)) (st.seats left) x) :=
        List.countP_congr fun x hx => by rw [key x hx]
      have hfil : W.filter (fun x => !(st.takes inn x && decide (x.ticket < c))) =
          W.filter (fun x => !(st.takes inn x && gets (W.filter (st.takes inn)) (st.seats left) x)) :=
        List.filter_congr fun x hx => by rw [key x hx]
      rw [hcount, hfil] at hr
      rw [ih _ _ hr e (List.mem_filter.2 ⟨he, by rw [Bool.not_eq_true _ |>.mp hn]; rfl⟩)]

/-- There is only one right answer: two sets of cut-offs that pass give everybody the same result. -/
theorem only_one (inn : List Nat) (a b : List (Stage × Nat)) (left : Nat) (W : List Entry)
    (same : a.map (·.1) = b.map (·.1))
    (ha : check inn a left W = true) (hb : check inn b left W = true) :
    ∀ e ∈ W, own inn a e = own inn b e := by
  intro e he
  rw [check_sound inn a left W ha e he, check_sound inn b left W hb e he, same]

/-- There is always a cut-off that fits, so every draw has a result that passes. -/
theorem fits_exists (W : List Entry) (q : Nat) : ∃ c, fits W q c = true := by
  have least : ∀ n, (q ≤ ahead W n ∨ ahead W n = W.length) →
      ∃ c, (q ≤ ahead W c ∨ ahead W c = W.length) ∧
        ∀ b < c, ¬(q ≤ ahead W b ∨ ahead W b = W.length) := by
    intro n
    induction n using Nat.strongRecOn with
    | _ n ih =>
      intro hn
      by_cases h : ∃ b, b < n ∧ (q ≤ ahead W b ∨ ahead W b = W.length)
      · obtain ⟨b, hb, hb'⟩ := h
        exact ih b hb hb'
      · exact ⟨n, hn, fun b hb hb' => h ⟨b, hb, hb'⟩⟩
  have hall : ahead W (top W (W.foldl (fun m e => max m e.ticket) 0 + 1) + 1) = W.length := by
    have hbound : ∀ (V : List Entry) (m : Nat), m ≤ V.foldl (fun m e => max m e.ticket) m ∧
        ∀ e ∈ V, e.ticket ≤ V.foldl (fun m e => max m e.ticket) m := by
      intro V
      induction V with
      | nil => simp
      | cons a V ih =>
        intro m
        simp only [List.foldl_cons, List.mem_cons]
        have h := ih (max m a.ticket)
        refine ⟨by omega, ?_⟩
        rintro e (rfl | he)
        · omega
        · exact h.2 e he
    refine List.countP_eq_length.2 fun e he => ?_
    have := le_top (c := W.foldl (fun m e => max m e.ticket) 0 + 1) he
      (by have := (hbound W 0).2 e he; omega)
    simp only [decide_eq_true_eq]; omega
  obtain ⟨c, hc, hmin⟩ := least _ (.inr hall)
  refine ⟨c, ?_⟩
  simp only [fits, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, beq_iff_eq]
  refine ⟨hc, ?_⟩
  by_cases h0 : ahead W c = 0
  · exact .inl h0
  · have hlt : top W c < c := by
      have aux : ∀ (V : List Entry) (m : Nat), m < c →
          V.foldl (fun m e => if e.ticket < c then max m e.ticket else m) m < c := by
        intro V
        induction V with
        | nil => simp
        | cons a V ih =>
          intro m hm
          simp only [List.foldl_cons]
          apply ih
          split <;> omega
      apply aux
      apply Nat.pos_of_ne_zero
      rintro rfl
      exact h0 (List.countP_eq_zero.2 (by simp))
    have := hmin _ hlt
    exact .inr (by omega)

/-! ### What the rule means for the people in it -/

/-- Nobody is passed over: if the first stage is for you and doesn't take you, then everybody it
does take has a lower ticket than yours. -/
theorem nobody_jumps (inn : List Nat) (st : Stage) (left : Nat) (W : List Entry)
    {you other : Entry} (hyou : st.takes inn you = true)
    (hno : gets (W.filter (st.takes inn)) (st.seats left) you = false)
    (hyes : gets (W.filter (st.takes inn)) (st.seats left) other = true) :
    st.takes inn you = true ∧ other.ticket < you.ticket := by
  refine ⟨hyou, ?_⟩
  simp only [gets, decide_eq_true_eq, decide_eq_false_iff_not] at hno hyes
  apply Decidable.byContradiction
  intro h
  have := ahead_mono (W.filter (st.takes inn)) (show you.ticket ≤ other.ticket by omega)
  omega

/-- The people whom a stage is for fill all of its seats, or all of them get in. -/
theorem no_seat_wasted {W : List Entry} {q c : Nat} (h : fits W q c = true) :
    q ≤ W.countP (gets W q) ∨ ∀ e ∈ W, gets W q e = true := by
  have hcount : W.countP (gets W q) = ahead W c :=
    List.countP_congr fun e he => by simpa using (fits_iff h he).symm
  simp only [fits, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, beq_iff_eq] at h
  rcases h.1 with h1 | h1
  · exact .inl (by omega)
  · exact .inr (List.countP_eq_length.1 (by omega))

/-- The order of the list doesn't matter, so nobody gains by where a name is written. -/
theorem order_free (inn : List Nat) (sts : List Stage) (left : Nat) {V W : List Entry}
    (p : V.Perm W) (e : Entry) : rule inn sts left V e = rule inn sts left W e := by
  induction sts generalizing left V W with
  | nil => rfl
  | cons st sts ih =>
    have hg : gets (V.filter (st.takes inn)) (st.seats left)
        = gets (W.filter (st.takes inn)) (st.seats left) := by
      funext x
      simp only [gets, ahead, (p.filter (st.takes inn)).countP_eq]
      rfl
    simp only [rule, hg]
    rw [p.countP_eq]
    split
    · rfl
    · rw [ih _ (p.filter _)]

/-! ### Several lists, one after another -/

/-- A list with its seats, its stages and their cut-offs, and the entries on it. -/
structure Sheet where
  seats : Nat
  rows : List (Stage × Nat)
  entries : List Entry

/-- The families that have a place once this list is done. -/
def Sheet.inn (s : Sheet) (before : List Nat) (who : Entry → Option Nat) : List Nat :=
  before ++ (s.entries.filter fun e => (who e).isSome).map (·.family)

/-- Results by the rule, list by list. -/
def ruleAll : List Nat → List Sheet → List (List (Option Nat))
  | _, [] => []
  | before, s :: rest =>
    let who := rule before (s.rows.map (·.1)) s.seats s.entries
    s.entries.map who :: ruleAll (s.inn before who) rest

/-- Results that people read off the cut-offs. -/
def ownAll : List Nat → List Sheet → List (List (Option Nat))
  | _, [] => []
  | before, s :: rest =>
    let who := own before s.rows
    s.entries.map who :: ownAll (s.inn before who) rest

def checkAll : List Nat → List Sheet → Bool
  | _, [] => true
  | before, s :: rest =>
    check before s.rows s.seats s.entries && checkAll (s.inn before (own before s.rows)) rest

/-- **The whole draw.** If the check says yes, every published result is the one the rule gives. -/
theorem checkAll_sound (before : List Nat) (sheets : List Sheet)
    (h : checkAll before sheets = true) : ownAll before sheets = ruleAll before sheets := by
  induction sheets generalizing before with
  | nil => rfl
  | cons s rest ih =>
    simp only [checkAll, Bool.and_eq_true] at h
    have key := check_sound before s.rows s.seats s.entries h.1
    have hinn : s.inn before (own before s.rows)
        = s.inn before (rule before (s.rows.map (·.1)) s.seats s.entries) := by
      simp only [Sheet.inn]
      congr 2
      exact List.filter_congr fun e he => by rw [key e he]
    simp only [ownAll, ruleAll]
    rw [← hinn, ih _ h.2, List.map_congr_left key]

/-! ### The same chance -/

/-- Everybody's groups, before any tickets are given out. -/
abbrev Name := Nat × List Nat

/-- Give family `f` the ticket `t f`. -/
def deal (t : Nat → Nat) (names : List Name) : List Entry :=
  names.map fun n => ⟨n.1, n.2, t n.1⟩

/-- Trade the places of `a` and `b`. -/
def trade (a b x : Nat) : Nat := if x = a then b else if x = b then a else x

theorem trade_trade (a b x : Nat) : trade a b (trade a b x) = x := by
  unfold trade; repeat' split
  all_goals simp_all

private theorem rule_congr (inn inn' : List Nat) (sts : List Stage) (left : Nat) (W : List Entry)
    (f : Entry → Entry) (hg : ∀ e, (f e).groups = e.groups) (ht : ∀ e, (f e).ticket = e.ticket)
    (hi : ∀ e, inn'.contains (f e).family = inn.contains e.family) (e : Entry) :
    rule inn' sts left (W.map f) (f e) = rule inn sts left W e := by
  induction sts generalizing left W with
  | nil => rfl
  | cons st sts ih =>
    have htake : ∀ x, st.takes inn' (f x) = st.takes inn x := by
      intro x
      unfold Stage.takes
      split
      · rfl
      · rw [hg]
      · exact hi x
    have hwin : ∀ x, (st.takes inn' (f x) &&
        gets ((W.map f).filter (st.takes inn')) (st.seats left) (f x)) =
        (st.takes inn x && gets (W.filter (st.takes inn)) (st.seats left) x) := by
      intro x
      rw [htake]
      congr 1
      have hc : ((W.map f).filter (st.takes inn')).countP (fun y => decide (y.ticket < x.ticket)) =
          (W.filter (st.takes inn)).countP (fun y => decide (y.ticket < x.ticket)) := by
        rw [List.countP_filter, List.countP_filter, List.countP_map]
        apply List.countP_congr
        intro y _
        simp only [Function.comp, ht, htake]
      simp only [gets, ahead, ht, hc]
      rfl
    simp only [rule]
    rw [hwin e]
    split
    · rfl
    · have h1 : (W.map f).countP (fun x => st.takes inn' x &&
          gets ((W.map f).filter (st.takes inn')) (st.seats left) x) =
          W.countP (fun x => st.takes inn x && gets (W.filter (st.takes inn)) (st.seats left) x) := by
        rw [List.countP_map]
        apply List.countP_congr
        intro x _
        simp only [Function.comp, hwin]
      have h2 : (W.map f).filter (fun x => !(st.takes inn' x &&
          gets ((W.map f).filter (st.takes inn')) (st.seats left) x)) =
          (W.filter (fun x => !(st.takes inn x &&
            gets (W.filter (st.takes inn)) (st.seats left) x))).map f := by
        rw [List.filter_map]
        congr 1
        apply List.filter_congr
        intro x _
        simp only [Function.comp, hwin]
      rw [h1, h2, ih]

/-- A list before any tickets are given out. -/
structure Plan where
  seats : Nat
  stages : List Stage
  names : List Name

/-- What each list gives each child, when family `f` has the ticket `t f`. This is `ruleAll`, written
for names: see `results_ruleAll`. -/
def results (t : Nat → Nat) : List Nat → List Plan → List (Name → Option Nat)
  | _, [] => []
  | inn, p :: rest =>
    let who := fun n : Name => rule inn p.stages p.seats (deal t p.names) ⟨n.1, n.2, t n.1⟩
    who :: results t (inn ++ (p.names.filter fun n => (who n).isSome).map (·.1)) rest

theorem results_ruleAll (t : Nat → Nat) (inn : List Nat) (cuts : Plan → List Nat)
    (hc : ∀ p, (cuts p).length = p.stages.length) (plans : List Plan) :
    ruleAll inn (plans.map fun p => ⟨p.seats, p.stages.zip (cuts p), deal t p.names⟩) =
      List.zipWith (fun p who => p.names.map who) plans (results t inn plans) := by
  induction plans generalizing inn with
  | nil => rfl
  | cons p rest ih =>
    have h : (p.stages.zip (cuts p)).map (·.1) = p.stages :=
      List.map_fst_zip (by rw [hc]; exact Nat.le_refl _)
    simp only [List.map_cons, ruleAll, results, List.zipWith_cons_cons, h, Sheet.inn, deal,
      List.map_map, List.filter_map]
    rw [← ih]
    rfl

/-- **The same chance.** `a` and `b` are two families whose children are on the same lists in the
same groups. If they trade tickets, they trade results, on every list, and nobody else's result
changes. So the ways of dealing tickets that give one family a place pair off, one to one, with
those that give the other family the same place. -/
theorem same_chance (t : Nat → Nat) (a b : Nat) (plans : List Plan)
    (alike : ∀ p ∈ plans, (p.names.map fun n => (trade a b n.1, n.2)).Perm p.names) :
    results (fun x => t (trade a b x)) [] plans =
      (results t [] plans).map fun who n => who (trade a b n.1, n.2) := by
  suffices H : ∀ inn inn' : List Nat, (∀ x, inn'.contains (trade a b x) = inn.contains x) →
      results (fun x => t (trade a b x)) inn' plans =
        (results t inn plans).map fun who n => who (trade a b n.1, n.2) from H [] [] (by simp)
  induction plans with
  | nil => intros; rfl
  | cons p rest ih =>
    intro inn inn' hinn
    have hp := alike p (by simp)
    have key : ∀ n : Name,
        rule inn' p.stages p.seats (deal (fun x => t (trade a b x)) p.names)
          ⟨n.1, n.2, t (trade a b n.1)⟩ =
        rule inn p.stages p.seats (deal t p.names)
          ⟨trade a b n.1, n.2, t (trade a b n.1)⟩ := by
      intro n
      let f : Entry → Entry := fun e => { e with family := trade a b e.family }
      have h1 : deal (fun x => t (trade a b x)) p.names =
          (deal t (p.names.map fun n => (trade a b n.1, n.2))).map f := by
        simp only [deal, List.map_map]
        apply List.map_congr_left
        intro n _
        simp [f, Function.comp, trade_trade]
      have h2 : (⟨n.1, n.2, t (trade a b n.1)⟩ : Entry) =
          f ⟨trade a b n.1, n.2, t (trade a b n.1)⟩ := by simp [f, trade_trade]
      rw [h1, h2, rule_congr inn inn' p.stages p.seats _ f (fun _ => rfl) (fun _ => rfl)
        (fun e => hinn e.family)]
      exact order_free _ _ _ (hp.map _) _
    simp only [results, List.map_cons, key]
    congr 1
    apply ih fun q hq => alike q (List.mem_cons_of_mem _ hq)
    intro x
    rw [Bool.eq_iff_iff]
    simp only [List.contains_iff_mem, List.mem_append, List.mem_map, List.mem_filter]
    have hx := hinn x
    rw [Bool.eq_iff_iff, List.contains_iff_mem, List.contains_iff_mem] at hx
    rw [hx]
    refine or_congr Iff.rfl ⟨?_, ?_⟩
    · rintro ⟨n, ⟨hn, hs⟩, he⟩
      refine ⟨(trade a b n.1, n.2), ⟨hp.subset (List.mem_map_of_mem hn), hs⟩, ?_⟩
      simp only [he, trade_trade]
    · rintro ⟨n, ⟨hn, hs⟩, he⟩
      refine ⟨(trade a b n.1, n.2), ⟨hp.subset (List.mem_map_of_mem hn), ?_⟩, ?_⟩
      · simpa only [trade_trade] using hs
      · simp only [he]

end GlassBowl
