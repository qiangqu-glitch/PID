# Syngas flow PI

Evidence: synthetic; no plant or vendor-block validation.

Flow often has a fast first-order response, but valve dynamics, pressure drop and filtering limit usable bandwidth. This is a local stable model; every data signal is in percent of span.

Confirm the 0.1 s execution period, then compare noise and OP movement for Lambda/SIMC. Change the period to 1 s, recalculate and explain the slower usable bandwidth.

## Lambda / ISA expected values (seconds)

- lKc: 1.96078431373
- lTi: 4.00000000000
- lTd: 0.00000000000

## Inputs and as-found

Project: 01-flow.project.json; CSV: 01-flow.csv

As-found, vendor verification, field observations and approval: pending.

Do not replace the PID execution period with the synthetic CSV logging interval.

Teaching settings are not plant download approval.
