## (a) soundness and tightness: the largest |a - b| / bound over all elements of all cases

| program | form | cases | fixed: worst ratio | fixed: rejected cases | running: worst ratio | running: rejected cases | inconclusive cases |
|---|---|---|---|---|---|---|---|
| attention | origin / today | 30 | 0.015 | 0 | 0.187 | 0 | 12 |
| attention | origin / random | 360 | 0.019 | 0 | 0.275 | 0 | 0 |
| attention | origin / scale | 480 | 6.815 | 1 | 0.211 | 0 | 328 |
| attention | split-sum / today | 30 | 0.015 | 0 | 0.187 | 0 | 12 |
| attention | split-sum / random | 360 | 0.021 | 0 | 0.275 | 0 | 0 |
| attention | split-sum / scale | 480 | 1.490 | 1 | 0.211 | 0 | 328 |
| attention | inline / today | 30 | 0.015 | 0 | 0.187 | 0 | 12 |
| attention | inline / random | 360 | 0.019 | 0 | 0.275 | 0 | 0 |
| attention | inline / scale | 480 | 6.815 | 1 | 0.211 | 0 | 328 |
| attention | inline+split-sum / today | 30 | 0.015 | 0 | 0.187 | 0 | 12 |
| attention | inline+split-sum / random | 360 | 0.021 | 0 | 0.275 | 0 | 0 |
| attention | inline+split-sum / scale | 480 | 1.490 | 1 | 0.211 | 0 | 328 |
| attention | split-sum+inline / today | 30 | 0.015 | 0 | 0.187 | 0 | 12 |
| attention | split-sum+inline / random | 360 | 0.021 | 0 | 0.275 | 0 | 0 |
| attention | split-sum+inline / scale | 480 | 1.490 | 1 | 0.211 | 0 | 328 |
| conv2d | origin / today | 21 | 0.247 | 0 | 0.172 | 0 | 6 |
| conv2d | origin / random | 198 | 0.256 | 0 | 0.333 | 0 | 0 |
| conv2d | origin / scale | 272 | 99451.808 | 47 | 0.343 | 0 | 0 |
| conv2d | split-sum / today | 21 | 0.247 | 0 | 0.172 | 0 | 6 |
| conv2d | split-sum / random | 198 | 0.256 | 0 | 0.333 | 0 | 0 |
| conv2d | split-sum / scale | 272 | 99451.808 | 47 | 0.343 | 0 | 0 |
| conv2d | inline / today | 21 | 0.247 | 0 | 0.172 | 0 | 6 |
| conv2d | inline / random | 198 | 0.256 | 0 | 0.333 | 0 | 0 |
| conv2d | inline / scale | 272 | 99451.808 | 47 | 0.343 | 0 | 0 |
| conv2d | inline+split-sum / today | 21 | 0.247 | 0 | 0.172 | 0 | 6 |
| conv2d | inline+split-sum / random | 198 | 0.256 | 0 | 0.333 | 0 | 0 |
| conv2d | inline+split-sum / scale | 272 | 99451.808 | 47 | 0.343 | 0 | 0 |
| conv2d | split-sum+inline / today | 21 | 0.247 | 0 | 0.172 | 0 | 6 |
| conv2d | split-sum+inline / random | 198 | 0.256 | 0 | 0.333 | 0 | 0 |
| conv2d | split-sum+inline / scale | 272 | 99451.808 | 47 | 0.343 | 0 | 0 |
| layernorm | origin / today | 24 | 0.013 | 0 | 0.359 | 0 | 10 |
| layernorm | origin / random | 360 | 0.042 | 0 | 0.784 | 0 | 34 |
| layernorm | origin / scale | 480 | 66.225 | 70 | 0.957 | 0 | 64 |
| layernorm | split-sum / today | 24 | 0.023 | 0 | 0.359 | 0 | 10 |
| layernorm | split-sum / random | 360 | 0.042 | 0 | 0.784 | 0 | 34 |
| layernorm | split-sum / scale | 480 | 66.225 | 69 | 0.957 | 0 | 64 |
| layernorm | inline / today | 24 | 0.013 | 0 | 0.359 | 0 | 10 |
| layernorm | inline / random | 360 | 0.042 | 0 | 0.784 | 0 | 34 |
| layernorm | inline / scale | 480 | 66.225 | 70 | 0.957 | 0 | 64 |
| layernorm | inline+split-sum / today | 24 | 0.023 | 0 | 0.359 | 0 | 10 |
| layernorm | inline+split-sum / random | 360 | 0.042 | 0 | 0.784 | 0 | 34 |
| layernorm | inline+split-sum / scale | 480 | 66.225 | 69 | 0.957 | 0 | 64 |
| layernorm | split-sum+inline / today | 24 | 0.023 | 0 | 0.359 | 0 | 10 |
| layernorm | split-sum+inline / random | 360 | 0.042 | 0 | 0.784 | 0 | 34 |
| layernorm | split-sum+inline / scale | 480 | 66.225 | 69 | 0.957 | 0 | 64 |
| matmul | origin / today | 27 | 0.029 | 0 | 0.510 | 0 | 9 |
| matmul | origin / random | 360 | 0.041 | 0 | 0.975 | 0 | 0 |
| matmul | origin / scale | 480 | 1619.166 | 44 | 0.998 | 0 | 0 |
| matmul | split-sum / today | 27 | 0.029 | 0 | 0.510 | 0 | 9 |
| matmul | split-sum / random | 360 | 0.041 | 0 | 0.975 | 0 | 0 |
| matmul | split-sum / scale | 480 | 1619.166 | 44 | 0.998 | 0 | 0 |
| matmul | inline / today | 27 | 0.029 | 0 | 0.510 | 0 | 9 |
| matmul | inline / random | 360 | 0.041 | 0 | 0.975 | 0 | 0 |
| matmul | inline / scale | 480 | 1619.166 | 44 | 0.998 | 0 | 0 |
| matmul | inline+split-sum / today | 27 | 0.029 | 0 | 0.510 | 0 | 9 |
| matmul | inline+split-sum / random | 360 | 0.041 | 0 | 0.975 | 0 | 0 |
| matmul | inline+split-sum / scale | 480 | 1619.166 | 44 | 0.998 | 0 | 0 |
| matmul | split-sum+inline / today | 27 | 0.029 | 0 | 0.510 | 0 | 9 |
| matmul | split-sum+inline / random | 360 | 0.041 | 0 | 0.975 | 0 | 0 |
| matmul | split-sum+inline / scale | 480 | 1619.166 | 44 | 0.998 | 0 | 0 |
| mlp | origin / today | 30 | 0.059 | 0 | 0.231 | 0 | 9 |
| mlp | origin / random | 360 | 0.051 | 0 | 0.707 | 0 | 0 |
| mlp | origin / scale | 480 | 30.781 | 21 | 0.944 | 0 | 0 |
| mlp | split-sum / today | 30 | 0.059 | 0 | 0.231 | 0 | 9 |
| mlp | split-sum / random | 360 | 0.103 | 0 | 0.707 | 0 | 0 |
| mlp | split-sum / scale | 480 | 30.781 | 21 | 0.944 | 0 | 0 |
| mlp | inline / today | 30 | 0.059 | 0 | 0.231 | 0 | 9 |
| mlp | inline / random | 360 | 0.051 | 0 | 0.707 | 0 | 0 |
| mlp | inline / scale | 480 | 30.781 | 21 | 0.944 | 0 | 0 |
| mlp | inline+split-sum / today | 30 | 0.059 | 0 | 0.231 | 0 | 9 |
| mlp | inline+split-sum / random | 360 | 0.103 | 0 | 0.707 | 0 | 0 |
| mlp | inline+split-sum / scale | 480 | 30.781 | 21 | 0.944 | 0 | 0 |
| mlp | split-sum+inline / today | 30 | 0.059 | 0 | 0.231 | 0 | 9 |
| mlp | split-sum+inline / random | 360 | 0.103 | 0 | 0.707 | 0 | 0 |
| mlp | split-sum+inline / scale | 480 | 30.781 | 21 | 0.944 | 0 | 0 |
| softmax | origin / today | 24 | 0.005 | 0 | 0.323 | 0 | 9 |
| softmax | origin / random | 360 | 0.007 | 0 | 0.470 | 0 | 0 |
| softmax | origin / scale | 480 | 0.006 | 0 | 0.377 | 0 | 0 |
| softmax | split-sum / today | 24 | 0.005 | 0 | 0.323 | 0 | 9 |
| softmax | split-sum / random | 360 | 0.006 | 0 | 0.445 | 0 | 0 |
| softmax | split-sum / scale | 480 | 0.005 | 0 | 0.377 | 0 | 0 |
| softmax | inline / today | 24 | 0.005 | 0 | 0.323 | 0 | 9 |
| softmax | inline / random | 360 | 0.007 | 0 | 0.470 | 0 | 0 |
| softmax | inline / scale | 480 | 0.006 | 0 | 0.377 | 0 | 0 |
| softmax | inline+split-sum / today | 24 | 0.005 | 0 | 0.323 | 0 | 9 |
| softmax | inline+split-sum / random | 360 | 0.006 | 0 | 0.445 | 0 | 0 |
| softmax | inline+split-sum / scale | 480 | 0.005 | 0 | 0.377 | 0 | 0 |
| softmax | split-sum+inline / today | 24 | 0.005 | 0 | 0.323 | 0 | 9 |
| softmax | split-sum+inline / random | 360 | 0.006 | 0 | 0.445 | 0 | 0 |
| softmax | split-sum+inline / scale | 480 | 0.005 | 0 | 0.377 | 0 | 0 |

running-rule rejections of a legal form: 0 (must be 0)

## (b) corpus acceptance through the pass runner

| program | passes | fixed | running |
|---|---|---|---|
| attention | split-sum | accepted | accepted |
| attention | inline | accepted | accepted |
| attention | inline, split-sum | accepted, accepted | accepted, accepted |
| attention | split-sum, inline | accepted, accepted | accepted, accepted |
| conv2d | split-sum | accepted | accepted |
| conv2d | inline | accepted | accepted |
| conv2d | inline, split-sum | accepted, accepted | accepted, accepted |
| conv2d | split-sum, inline | accepted, accepted | accepted, accepted |
| layernorm | split-sum | accepted | accepted |
| layernorm | inline | accepted | accepted |
| layernorm | inline, split-sum | accepted, accepted | accepted, accepted |
| layernorm | split-sum, inline | accepted, accepted | accepted, accepted |
| matmul | split-sum | accepted | accepted |
| matmul | inline | accepted | accepted |
| matmul | inline, split-sum | accepted, accepted | accepted, accepted |
| matmul | split-sum, inline | accepted, accepted | accepted, accepted |
| mlp | split-sum | accepted | accepted |
| mlp | inline | accepted | accepted |
| mlp | inline, split-sum | accepted, accepted | accepted, accepted |
| mlp | split-sum, inline | accepted, accepted | accepted, accepted |
| softmax | split-sum | accepted | accepted |
| softmax | inline | accepted | accepted |
| softmax | inline, split-sum | accepted, accepted | accepted, accepted |
| softmax | split-sum, inline | accepted, accepted | accepted, accepted |

verdicts differing from optimizeTix's (today's): 0 (must be 0)
