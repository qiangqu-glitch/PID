# Grey-water surge inventory

Evidence: synthetic; no plant or vendor-block validation.

A surge vessel absorbs inflow changes through inventory; smooth outflow matters more than tight SP tracking. Allow 20 level points for a 10-OP-point equivalent inflow change.

Inspect the ideal check: level peak about 14.715 points and peak outflow change about 11.353 points; verify physical headroom. The CSV illustrates integrating inventory, not closed-loop averaging validation.

## Lambda / ISA expected values (seconds)

- lKc: -0.500000000000
- lTi: 1600.00000000
- lTd: 0.00000000000

## Inputs and as-found

Project: 04-surge-level.project.json; CSV: 04-surge-level.csv

As-found, vendor verification, field observations and approval: pending.

d_max is equivalent inflow change, not allowed valve travel; initial level and saturation still matter.

Teaching settings are not plant download approval.
