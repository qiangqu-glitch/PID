# Two-lag heat-exchanger PID

Evidence: synthetic; no plant or vendor-block validation.

Thermal mass and thermowell each contribute a lag. PID retains both constants; do not add the PI half-rule delay again on the PID path.

Use derivative-on-PV and N=10, compare PI, then enter measured noise to decide whether derivative remains useful.

## Lambda / ISA expected values (seconds)

- lKc: 3.30969267139
- lTi: 140.000000000
- lTd: 17.1428571429

## Inputs and as-found

Project: 05-temperature.project.json; CSV: 05-temperature.csv

As-found, vendor verification, field observations and approval: pending.

Quiet synthetic data do not establish that the real temperature measurement supports derivative.

Teaching settings are not plant download approval.
