# Steam-load feedforward

Evidence: synthetic; no plant or vendor-block validation.

Manipulated path is 1.2/(60s+1) with 10 s delay; disturbance path .6/(30s+1) with 20 s delay. Their ratio gives feedforward -.5*(60s+1)/(30s+1)*exp(-10s).

Project/CSV represent the manipulated path only. Enter both channels in the toolbox, then change disturbance delay to 10 and 5 s to distinguish causal cancellation from required preview.

## Lambda / ISA expected values (seconds)

- lKc: 1.23456790123
- lTi: 60.0000000000
- lTd: 0.00000000000

## Inputs and as-found

Project: 07-feedforward.project.json; CSV: 07-feedforward.csv

As-found, vendor verification, field observations and approval: pending.

Smith cannot universally reveal future unknown disturbances; establish the disturbance sensor location and units.

Teaching settings are not plant download approval.
