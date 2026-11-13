# Common tuning across loads

Evidence: synthetic; no plant or vendor-block validation.

Low/normal/high loads have K=.6,1,1.6 and different lag/delay. Nominal tuning does not cover every load.

The project includes three operating models. Run robust PI at Ms/Mt target 1.4; inspect every constraint and response. CSV represents nominal load only.

## Lambda / ISA expected values (seconds)

- lKc: 1.14285714286
- lTi: 60.0000000000
- lTd: 0.00000000000

## Inputs and as-found

Project: 10-multi-load.project.json; CSV: 10-multi-load.csv

As-found, vendor verification, field observations and approval: pending.

Do not average away the worst case or treat a gain-sign reversal as ordinary scheduling.

Teaching settings are not plant download approval.
