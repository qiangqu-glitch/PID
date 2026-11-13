# Temperature-flow cascade

Evidence: synthetic; no plant or vendor-block validation.

Inner T=20 s, theta=2 s, K=.5 and lambda_i=6 s. Its approximate 8 s closed-loop response plus 5 s outer extra delay gives 13 s outer design delay.

The project loads only the reduced outer model. Enter the cascade table separately and run both loops: inner Kc=5, Ti=20 s; outer Kc=3.84615, Ti=200 s; separation ratio 25.

## Lambda / ISA expected values (seconds)

- lKc: 3.84615384615
- lTi: 200.000000000
- lTd: 0.00000000000

## Inputs and as-found

Project: 06-cascade.project.json; CSV: 06-cascade.csv

As-found, vendor verification, field observations and approval: pending.

Outer Kp is outer PV/inner SP, not the valve-to-outer-PV gain.

Teaching settings are not plant download approval.
