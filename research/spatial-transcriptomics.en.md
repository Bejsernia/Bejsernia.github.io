## What can a tissue section tell us?

A pathologist can see how the shapes and arrangements of cells change across a tissue section. Spatial transcriptomics adds another layer of information by measuring where genes are expressed. Sequencing every slide is costly. We asked whether a model trained on paired images and measurements could infer the spatial distribution of gene expression from a new H&E-stained section.

## Why preserve the neighborhood?

A small image patch reveals cellular detail, but it may offer little evidence of whether it comes from a tumor core or its boundary. Our model, HiST, extracts features from individual patches and places them back in their original positions on a feature map. A multiscale convolutional network learns from both local texture and larger tissue structures. It predicts tumor regions and estimates gene expression at individual spatial locations.

## How did we test the predictions?

We used 102 spatial transcriptomics slides from five cancer types. Within each cancer type, we held out one slide at a time, trained on the remaining slides and compared predictions with measurements on the held-out slide. We evaluated genes with spatially varying expression. In colorectal cancer, for example, the mean Pearson correlation between predicted and measured ACTB expression reached 0.96.

<!--results-->

## Differences within a tumor

On one colorectal cancer slide, clustering the predicted expression profiles revealed three groups within the tumor. One occupied the core and another surrounded it. Copy number variation estimated from measured transcriptomes showed a similar spatial pattern. This example illustrates how the predictions can help explore heterogeneity within a single tumor.

We also studied prognosis in five TCGA cancer cohorts. In breast cancer, a survival model combining predicted expression profiles with clinical information achieved a concordance index of 0.78 in five-fold cross-validation.

## What still needs to be measured?

Genes whose expression has little visible relationship to tissue morphology are difficult to predict reliably. Performance can also change across platforms and cohorts. Direct measurements remain important for these genes, and the prognostic findings need prospective validation.
