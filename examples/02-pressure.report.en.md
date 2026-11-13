# Non-self-regulating gas pressure

Evidence: synthetic; no plant or vendor-block validation.

Inventory imbalance accumulates into pressure; this case assumes insufficient outlet pressure self-regulation. Derive Ki from a change in pressure slope, not from the last PV point.

Import the pressure pulse, select IPDT and observe the retained pressure offset after the pulse. Compare recovery and output headroom for different lambda values.

## Lambda / ISA expected values (seconds)

- lKc: 51.6698172653
- lTi: 20.5000000000
- lTd: 0.00000000000

## Inputs and as-found

Project: 02-pressure.project.json; CSV: 02-pressure.csv

As-found, vendor verification, field observations and approval: pending.

Gasifier pressure is not always integrating: if outflow rises with pressure, compare a self-regulating model.

Teaching settings are not plant download approval.
