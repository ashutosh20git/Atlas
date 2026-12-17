% ITCT Lab, Expt 1: Huffman and Shannon-Fano coding
% Runs in Octave or MATLAB with no extra packages.
% Code lengths are worked out by hand, so the result does not depend on huffmandict.
1; % tells Octave this file is a script that also defines functions

function len = huffman_lengths(counts)
  % Code length of each symbol. On a tie the node created first is taken first.
  w = counts;                    % weight of each node still in the pool
  born = 1:numel(counts);        % creation order of each node
  members = num2cell(1:numel(counts));
  len = zeros(1, numel(counts));
  next = numel(counts) + 1;
  while numel(w) > 1
    [~, i] = sortrows([w(:) born(:)]);  % lightest first, then oldest
    a = i(1); b = i(2);
    merged = [members{a} members{b}];
    len(merged) = len(merged) + 1;      % every symbol under the merge moves one level down %[blank: + 1]
    keep = setdiff(1:numel(w), [a b]);
    w = [w(keep) w(a) + w(b)];
    born = [born(keep) next];
    members = [members(keep) {merged}];
    next = next + 1;
  end
end

function len = shannon_fano_lengths(counts)
  % Sort largest first, split where the two sums are closest, repeat on each part.
  [~, idx] = sort(counts, 'descend');   % sort is stable, so ties keep symbol order
  len = zeros(1, numel(counts));
  len(idx) = sf_split(counts(idx));
end

function len = sf_split(c)
  len = zeros(1, numel(c));
  if numel(c) == 1
    return;
  end
  running = cumsum(c);
  [~, k] = min(abs(running(end) - 2 * running(1:end-1)));  % min returns the earlier split on a tie
  len(1:k) = 1 + sf_split(c(1:k));
  len(k+1:end) = 1 + sf_split(c(k+1:end));
end

% Main program
counts = [6 4 3 2 1];                  % symbols A to E
p = counts / sum(counts);
H = -sum(p .* log2(p));                % entropy in bits per symbol %[blank: log2]
fprintf('Entropy H = %.4f bits/symbol\n', H);

methods = {'Huffman', 'Shannon-Fano'};
for m = 1:numel(methods)
  if m == 1
    len = huffman_lengths(counts);
  else
    len = shannon_fano_lengths(counts);
  end
  L = sum(p .* len);                   % average code length %[blank: p .* len]
  efficiency = H / L;                  %[blank: H / L]
  redundancy = 1 - efficiency;
  fprintf('%s: lengths %s, L = %.4f, efficiency = %.2f%%, redundancy = %.2f%%\n', ...
          methods{m}, mat2str(len), L, 100 * efficiency, 100 * redundancy);
end
