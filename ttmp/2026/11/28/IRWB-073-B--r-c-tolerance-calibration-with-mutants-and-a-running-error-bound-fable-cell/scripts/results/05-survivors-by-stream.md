Rejections under each rule, per stream: cases on which the rule rejects the mutant and accepts the base, of the cases of that stream.

| program | mutant | rule | signed | positive | half-ulp | tiny | huge | offset | alternating |
|---|---|---|---|---|---|---|---|---|---|
| attention | wrong-op max-to-sum shift#0 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 57/60 | 57/60 | 57/60 |
| attention | wrong-op max-to-sum shift#0 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 6/60 | 6/60 |
| attention | sign negate-read shift#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 53/60 |
| attention | sign negate-read shift#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 7/60 | 6/60 |
| attention | swap transpose-read shift#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 55/60 | 54/60 | 51/60 |
| attention | swap transpose-read shift#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 5/60 | 5/60 |
| attention | swap wrong-tensor → q shift#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| attention | swap wrong-tensor → q shift#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 7/60 | 7/60 |
| attention | drop-term drop-subtrahend e#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| attention | drop-term drop-subtrahend e#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 7/60 | 7/60 |
| attention | dup-term dup-subtrahend e#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| attention | dup-term dup-subtrahend e#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 7/60 | 7/60 |
| attention | wrong-op -to+ e#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| attention | wrong-op -to+ e#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 7/60 | 7/60 |
| attention | sign negate-read e#3 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| attention | sign negate-read e#3 | running | 0/60 | 0/60 | 0/60 | 0/60 | 0/60 | 7/60 | 7/60 |
| softmax | wrong-op max-to-sum m#0 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 55/60 | 55/60 | 54/60 |
| softmax | wrong-op max-to-sum m#0 | running | 0/60 | 0/60 | 0/60 | 0/60 | 55/60 | 55/60 | 54/60 |
| softmax | sign negate-read m#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 5/60 |
| softmax | sign negate-read m#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 5/60 |
| softmax | swap transpose-read m#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 52/60 | 0/60 | 28/60 |
| softmax | swap transpose-read m#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 52/60 | 0/60 | 28/60 |
| softmax | drop-term drop-subtrahend e#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| softmax | drop-term drop-subtrahend e#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| softmax | dup-term dup-subtrahend e#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| softmax | dup-term dup-subtrahend e#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| softmax | wrong-op -to+ e#1 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| softmax | wrong-op -to+ e#1 | running | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| softmax | sign negate-read e#3 | fixed | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |
| softmax | sign negate-read e#3 | running | 0/60 | 0/60 | 0/60 | 0/60 | 60/60 | 60/60 | 60/60 |

Survivors rejected on at least one case of the stream, of 15:

| rule | signed | positive | half-ulp | tiny | huge | offset | alternating |
|---|---|---|---|---|---|---|---|
| fixed | 0 | 0 | 0 | 0 | 15 | 14 | 15 |
| running | 0 | 0 | 0 | 0 | 7 | 14 | 15 |
