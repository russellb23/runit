//! Shift planner. Pure functions (no database, no I/O) so they can be tested in isolation.
//!
//! Two methods produce a proposed rota for a run of consecutive shifts:
//! - **rotation** (the default): round robin from where the current rotation is, skipping anyone who is away;
//! - **balanced**: a beam search that minimises, in this order,
//!   1. rest-rule violations (a member starting a shift sooner than `min_rest` after their last one),
//!   2. the sum of squared workloads, where each member's workload starts from their recent history, so people
//!      who have carried more lately are given fewer shifts,
//!   3. bunching, a soft preference for evenly spaced shifts (everyone else's turn comes before yours again).
//!
//! Times and workloads are integer minutes so results are exact and reproducible. The expected values in the
//! tests come from `tools/shift_planner_reference.py`, and a property test checks the beam search against an
//! exhaustive search on small random instances.

use chrono::{ DateTime, Utc };
use std::collections::HashMap;

/// One shift: minutes since the epoch (any consistent origin works).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Slot {
    pub start: i64,
    pub end: i64,
}

/// Consecutive shifts of `shift` minutes covering `[start, end)`; the last one is shortened to fit.
pub fn make_slots(start: i64, end: i64, shift: i64) -> Vec<Slot> {
    let mut slots = Vec::new();
    if shift <= 0 {
        return slots;
    }
    let mut cursor = start;
    while cursor < end {
        slots.push(Slot { start: cursor, end: (cursor + shift).min(end) });
        cursor += shift;
    }
    slots
}

fn available(away: &[(i64, i64)], start: i64, end: i64) -> bool {
    !away.iter().any(|&(a, b)| a < end && start < b)
}

fn rest_ok(previous_end: Option<i64>, start: i64, min_rest: i64) -> bool {
    previous_end.is_none_or(|p| p + min_rest <= start)
}

/// Soft penalty for returning sooner than everyone else's turn: the ideal gap is (members - 1) shifts.
fn bunch(previous_end: Option<i64>, start: i64, minutes: i64, members: usize) -> i64 {
    match previous_end {
        None => 0,
        Some(p) => {
            let gap = (start - p).max(0);
            let soft = ((members as i64) - 1) * minutes;
            if gap < soft {
                (soft - gap) * (soft - gap)
            } else {
                0
            }
        }
    }
}

/// Default method: round robin starting at member `offset`, skipping members who are away.
/// A slot nobody can take stays `None`.
pub fn rotation_plan(
    slots: &[Slot],
    member_count: usize,
    offset: usize,
    away: &[Vec<(i64, i64)>]
) -> Vec<Option<usize>> {
    let mut out = vec![None; slots.len()];
    if member_count == 0 {
        return out;
    }
    let mut pointer = offset % member_count;
    for (i, slot) in slots.iter().enumerate() {
        for k in 0..member_count {
            let index = (pointer + k) % member_count;
            if available(&away[index], slot.start, slot.end) {
                out[i] = Some(index);
                pointer = (index + 1) % member_count;
                break;
            }
        }
    }
    out
}

struct State {
    score: (usize, i64, i64),
    assign: Vec<i32>,
    load: Vec<i64>,
    previous_end: Vec<Option<i64>>,
    violations: usize,
    bunching: i64,
}

/// Balanced method: beam search of the given `width`. `initial_load` is each member's recent workload in
/// minutes, `last_end` the end of their latest shift before the plan starts, `away` their time off.
pub fn balanced_plan(
    slots: &[Slot],
    initial_load: &[i64],
    last_end: &[Option<i64>],
    away: &[Vec<(i64, i64)>],
    min_rest: i64,
    width: usize
) -> Vec<Option<usize>> {
    let n = initial_load.len();
    let mut states = vec![State {
        score: (0, 0, 0),
        assign: Vec::new(),
        load: initial_load.to_vec(),
        previous_end: last_end.to_vec(),
        violations: 0,
        bunching: 0,
    }];
    for slot in slots {
        let minutes = slot.end - slot.start;
        let mut next: HashMap<(Vec<i64>, Vec<Option<i64>>), State> = HashMap::new();
        for state in &states {
            let candidates: Vec<usize> = (0..n)
                .filter(|&m| available(&away[m], slot.start, slot.end))
                .collect();
            let mut offers: Vec<State> = Vec::new();
            if candidates.is_empty() {
                let mut assign = state.assign.clone();
                assign.push(-1);
                offers.push(State {
                    score: state.score,
                    assign,
                    load: state.load.clone(),
                    previous_end: state.previous_end.clone(),
                    violations: state.violations,
                    bunching: state.bunching,
                });
            }
            for &m in &candidates {
                let mut load = state.load.clone();
                load[m] += minutes;
                let mut previous_end = state.previous_end.clone();
                let violations =
                    state.violations +
                    usize::from(!rest_ok(state.previous_end[m], slot.start, min_rest));
                let bunching =
                    state.bunching + bunch(state.previous_end[m], slot.start, minutes, n);
                previous_end[m] = Some(slot.end);
                let mut assign = state.assign.clone();
                assign.push(m as i32);
                let score = (
                    violations,
                    load
                        .iter()
                        .map(|x| x * x)
                        .sum::<i64>(),
                    bunching,
                );
                offers.push(State { score, assign, load, previous_end, violations, bunching });
            }
            for offer in offers {
                let key = (offer.load.clone(), offer.previous_end.clone());
                let better = match next.get(&key) {
                    None => true,
                    Some(existing) =>
                        (offer.score, &offer.assign) < (existing.score, &existing.assign),
                };
                if better {
                    next.insert(key, offer);
                }
            }
        }
        states = next.into_values().collect();
        states.sort_by(|a, b| (a.score, &a.assign).cmp(&(b.score, &b.assign)));
        states.truncate(width.max(1));
    }
    states
        .into_iter()
        .next()
        .map(|s|
            s.assign
                .into_iter()
                .map(|x| usize::try_from(x).ok())
                .collect()
        )
        .unwrap_or_default()
}

/// For each slot, whether the member assigned to it starts sooner than `min_rest` after their previous shift.
pub fn short_rest_flags(
    slots: &[Slot],
    assign: &[Option<usize>],
    last_end: &[Option<i64>],
    min_rest: i64
) -> Vec<bool> {
    let mut last = last_end.to_vec();
    slots
        .iter()
        .zip(assign)
        .map(|(slot, member)| {
            match member {
                None => false,
                Some(m) => {
                    let short = !rest_ok(last[*m], slot.start, min_rest);
                    last[*m] = Some(slot.end);
                    short
                }
            }
        })
        .collect()
}

// ------------------------------------------------------------------ the existing rotation

/// The rotation slot containing `at` and when it ends. `None` before the rotation starts.
pub fn rotation_position(
    starts_at: DateTime<Utc>,
    interval_minutes: i32,
    at: DateTime<Utc>
) -> Option<(i64, DateTime<Utc>)> {
    let elapsed = (at - starts_at).num_seconds();
    let interval = i64::from(interval_minutes) * 60;
    if elapsed < 0 || interval <= 0 {
        return None;
    }
    let slot = elapsed / interval;
    Some((slot, starts_at + chrono::Duration::seconds((slot + 1) * interval)))
}

/// Index into the schedule's member list of whoever the rotation puts on call at `at`.
pub fn rotation_index(
    member_count: usize,
    starts_at: DateTime<Utc>,
    interval_minutes: i32,
    at: DateTime<Utc>
) -> Option<usize> {
    if member_count == 0 {
        return None;
    }
    rotation_position(starts_at, interval_minutes, at).map(
        |(slot, _)| (slot as usize) % member_count
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    const L: i64 = 1440;

    fn slots(n: i64) -> Vec<Slot> {
        make_slots(0, n * L, L)
    }
    fn nobody_away(n: usize) -> Vec<Vec<(i64, i64)>> {
        vec![Vec::new(); n]
    }
    fn some(v: &[usize]) -> Vec<Option<usize>> {
        v.iter()
            .map(|&x| Some(x))
            .collect()
    }
    fn balanced(
        s: &[Slot],
        init: &[i64],
        last: &[Option<i64>],
        away: &[Vec<(i64, i64)>],
        min_rest: i64
    ) -> Vec<Option<usize>> {
        balanced_plan(s, init, last, away, min_rest, 64)
    }

    #[test]
    fn make_slots_covers_the_period_and_shortens_the_last_one() {
        assert_eq!(
            make_slots(0, 5000, L),
            vec![
                Slot { start: 0, end: 1440 },
                Slot { start: 1440, end: 2880 },
                Slot { start: 2880, end: 4320 },
                Slot { start: 4320, end: 5000 }
            ]
        );
        assert!(make_slots(0, 100, 0).is_empty());
        assert!(make_slots(100, 100, 60).is_empty());
    }

    #[test]
    fn equal_loads_give_an_evenly_spaced_rota() {
        assert_eq!(
            balanced(&slots(6), &[0, 0, 0], &[None; 3], &nobody_away(3), L),
            some(&[0, 1, 2, 0, 1, 2])
        );
        assert_eq!(
            balanced(&slots(9), &[0; 4], &[None; 4], &nobody_away(4), L),
            some(&[0, 1, 2, 3, 0, 1, 2, 3, 0])
        );
    }

    #[test]
    fn people_who_carried_more_recently_get_fewer_shifts() {
        let plan = balanced(&slots(6), &[0, 0, 4320], &[None; 3], &nobody_away(3), L);
        assert_eq!(plan, some(&[0, 1, 0, 1, 0, 1]));
        assert!(!plan.contains(&Some(2)));
    }

    #[test]
    fn time_off_is_respected() {
        let mut away = nobody_away(3);
        away[1].push((1440, 2880));
        let plan = balanced(&slots(6), &[0, 0, 0], &[None; 3], &away, L);
        assert_eq!(plan, some(&[0, 2, 1, 0, 2, 1]));
        assert_ne!(plan[1], Some(1));
    }

    #[test]
    fn a_slot_nobody_can_take_is_left_empty() {
        let away = vec![vec![(2880, 4320)]; 3];
        assert_eq!(
            balanced(&slots(6), &[0; 3], &[None; 3], &away, L),
            vec![Some(0), Some(1), None, Some(0), Some(1), Some(2)]
        );
    }

    #[test]
    fn an_impossible_rest_rule_is_relaxed_and_flagged() {
        let s = slots(4);
        let plan = balanced(&s, &[0, 0], &[None, None], &nobody_away(2), 2 * L);
        assert_eq!(plan, some(&[0, 1, 1, 0]));
        assert_eq!(
            short_rest_flags(&s, &plan, &[None, None], 2 * L),
            vec![false, false, true, false]
        );
    }

    #[test]
    fn a_shift_that_just_ended_before_the_plan_counts_towards_rest() {
        let s = slots(6);
        let plan = balanced(&s, &[0; 3], &[Some(-60), None, None], &nobody_away(3), L);
        assert_eq!(plan, some(&[1, 2, 0, 1, 2, 0]));
        assert!(
            short_rest_flags(&s, &plan, &[Some(-60), None, None], L)
                .iter()
                .all(|f| !f)
        );
    }

    #[test]
    fn beam_search_avoids_a_rest_violation_that_a_plain_greedy_pass_causes() {
        let mut away = nobody_away(3);
        away[0].push((2880, 5760));
        away[1].push((1440, 4320));
        let s = slots(5);
        let plan = balanced(&s, &[1440, 0, 0], &[None; 3], &away, L);
        assert_eq!(plan, some(&[1, 0, 2, 1, 2]));
        assert!(
            short_rest_flags(&s, &plan, &[None; 3], L)
                .iter()
                .all(|f| !f)
        );
    }

    #[test]
    fn a_truncated_last_shift_is_handled() {
        let s = vec![
            Slot { start: 0, end: 720 },
            Slot { start: 720, end: 1440 },
            Slot { start: 1440, end: 1800 }
        ];
        assert_eq!(balanced(&s, &[0, 0], &[None, None], &nobody_away(2), 0), some(&[0, 1, 0]));
    }

    #[test]
    fn rotation_continues_from_the_offset_and_skips_people_who_are_away() {
        assert_eq!(rotation_plan(&slots(5), 3, 0, &nobody_away(3)), some(&[0, 1, 2, 0, 1]));
        let mut away = nobody_away(3);
        away[2].push((1440, 2880));
        assert_eq!(rotation_plan(&slots(5), 3, 1, &away), some(&[1, 0, 1, 2, 0]));
        assert_eq!(rotation_plan(&slots(2), 0, 0, &[]), vec![None, None]);
    }

    #[test]
    fn the_same_input_always_gives_the_same_plan() {
        let args = (slots(10), [0i64, 720, 1440, 0], [None, None, Some(-30), None], nobody_away(4));
        let first = balanced(&args.0, &args.1, &args.2, &args.3, L);
        assert_eq!(first, balanced(&args.0, &args.1, &args.2, &args.3, L));
    }

    #[test]
    fn rotation_formula_matches_the_escalation_worker() {
        let start = Utc.with_ymd_and_hms(2026, 1, 1, 0, 0, 0).unwrap();
        let at = |secs: i64| start + chrono::Duration::seconds(secs);
        assert_eq!(rotation_index(3, start, 60, at(7300)), Some(2));
        assert_eq!(rotation_index(3, start, 60, at(10800)), Some(0));
        assert_eq!(rotation_index(3, start, 60, at(-1)), None);
        assert_eq!(rotation_index(0, start, 60, at(10)), None);
        let (slot, ends) = rotation_position(start, 60, at(7300)).unwrap();
        assert_eq!((slot, ends), (2, at(10800)));
    }

    // ------------- property test: the beam search equals an exhaustive search on small random instances

    struct Lcg(u64);
    impl Lcg {
        fn below(&mut self, n: u64) -> u64 {
            self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            (self.0 >> 33) % n
        }
        fn pick<T: Copy>(&mut self, items: &[T]) -> T {
            items[self.below(items.len() as u64) as usize]
        }
    }

    fn plan_score(
        s: &[Slot],
        assign: &[Option<usize>],
        init: &[i64],
        last_end: &[Option<i64>],
        min_rest: i64
    ) -> (usize, i64, i64) {
        let n = init.len();
        let mut load = init.to_vec();
        let mut last = last_end.to_vec();
        let (mut violations, mut bunching) = (0usize, 0i64);
        for (slot, member) in s.iter().zip(assign) {
            if let Some(m) = *member {
                load[m] += slot.end - slot.start;
                violations += usize::from(!rest_ok(last[m], slot.start, min_rest));
                bunching += bunch(last[m], slot.start, slot.end - slot.start, n);
                last[m] = Some(slot.end);
            }
        }
        (
            violations,
            load
                .iter()
                .map(|x| x * x)
                .sum(),
            bunching,
        )
    }

    fn best_by_exhaustion(
        s: &[Slot],
        init: &[i64],
        last_end: &[Option<i64>],
        away: &[Vec<(i64, i64)>],
        min_rest: i64
    ) -> (usize, i64, i64) {
        fn walk(
            i: usize,
            s: &[Slot],
            current: &mut Vec<Option<usize>>,
            init: &[i64],
            last_end: &[Option<i64>],
            away: &[Vec<(i64, i64)>],
            min_rest: i64,
            best: &mut Option<(usize, i64, i64)>
        ) {
            if i == s.len() {
                let score = plan_score(s, current, init, last_end, min_rest);
                if best.is_none_or(|b| score < b) {
                    *best = Some(score);
                }
                return;
            }
            let options: Vec<Option<usize>> = {
                let found: Vec<Option<usize>> = (0..init.len())
                    .filter(|&m| available(&away[m], s[i].start, s[i].end))
                    .map(Some)
                    .collect();
                if found.is_empty() {
                    vec![None]
                } else {
                    found
                }
            };
            for option in options {
                current.push(option);
                walk(i + 1, s, current, init, last_end, away, min_rest, best);
                current.pop();
            }
        }
        let mut best = None;
        walk(0, s, &mut Vec::new(), init, last_end, away, min_rest, &mut best);
        best.unwrap()
    }

    #[test]
    fn beam_search_is_optimal_on_small_random_instances() {
        let mut rng = Lcg(11);
        for case in 0..200 {
            let members = 2 + (rng.below(3) as usize);
            let count = 3 + (rng.below(4) as i64);
            let length = rng.pick(&[480i64, 720, 1440]);
            let s = make_slots(0, count * length, length);
            let init: Vec<i64> = (0..members)
                .map(|_| rng.pick(&[0i64, 0, 720, 1440, 2880, 4320]))
                .collect();
            let last_end: Vec<Option<i64>> = (0..members)
                .map(|_| rng.pick(&[None, None, Some(-length), Some(-2 * length), Some(0)]))
                .collect();
            let away: Vec<Vec<(i64, i64)>> = (0..members)
                .map(|_| {
                    if rng.below(2) == 0 {
                        let from = rng.below((count * length) as u64) as i64;
                        vec![(from, from + length * rng.pick(&[1i64, 2, 3]))]
                    } else {
                        Vec::new()
                    }
                })
                .collect();
            let min_rest = rng.pick(&[0i64, length, 2 * length]);
            let plan = balanced_plan(&s, &init, &last_end, &away, min_rest, 64);
            assert_eq!(
                plan_score(&s, &plan, &init, &last_end, min_rest),
                best_by_exhaustion(&s, &init, &last_end, &away, min_rest),
                "case {case}: beam search was not optimal"
            );
            for (slot, member) in s.iter().zip(&plan) {
                if let Some(m) = member {
                    assert!(
                        available(&away[*m], slot.start, slot.end),
                        "case {case}: assigned someone who is away"
                    );
                }
            }
        }
    }
}
