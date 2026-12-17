% ITCT Lab, Expt 7: Source and channel coding of a text file
% Text -> Huffman -> Hamming (7,4) -> binary symmetric channel -> decode -> text
% Runs in Octave or MATLAB with no extra packages.
1; % script file that also defines functions

function codes = huffman_codes(counts)
  % Code word for each symbol. On a tie the node created first is taken first.
  n = numel(counts); codes = repmat({''}, 1, n);
  if n == 1, codes{1} = '0'; return; end
  w = counts; born = 1:n; members = num2cell(1:n); next = n + 1;
  while numel(w) > 1
    [~, i] = sortrows([w(:) born(:)]); a = i(1); b = i(2);
    for k = members{a}, codes{k} = ['1' codes{k}]; end
    for k = members{b}, codes{k} = ['0' codes{k}]; end
    keep = setdiff(1:numel(w), [a b]);
    merged = [members{a} members{b}];
    w = [w(keep) w(a) + w(b)]; born = [born(keep) next]; members = [members(keep) {merged}];
    next = next + 1;
  end
end

% Main program
text = 'information theory and coding';
p_error = 0.01;                        % bit error rate of the channel
rand('seed', 1);                       % repeatable channel errors

[syms, ~, idx] = unique(double(text));
counts = accumarray(idx(:), 1)';
codes = huffman_codes(counts);
bits = [codes{idx}] - '0';             % Huffman bit stream
fprintf('Text %d bits, Huffman %d bits\n', 8 * numel(text), numel(bits));

P = [1 1 0; 0 1 1; 1 1 1; 1 0 1]; G = [eye(4) P]; H = [P' eye(3)];
pad = mod(-numel(bits), 4);
blocks = reshape([bits zeros(1, pad)], 4, [])';
tx = mod(blocks * G, 2);               % Hamming (7,4) %[blank: blocks * G]
rx = xor(tx, rand(size(tx)) < p_error);% binary symmetric channel %[blank: rand(size(tx)) < p_error]
fprintf('Channel bits %d, errors added %d\n', numel(tx), sum(rx(:) ~= tx(:)));

for k = 1:size(rx, 1)
  s = mod(rx(k, :) * H', 2);
  if any(s)
    pos = find(all(H == s', 1)); rx(k, pos) = 1 - rx(k, pos);
  end
end
out = reshape(rx(:, 1:4)', 1, []); out = out(1:numel(bits));

decoded = ''; word = '';
for b = out
  word = [word char('0' + b)];
  k = find(strcmp(codes, word));
  if ~isempty(k), decoded = [decoded char(syms(k))]; word = ''; end   %[blank: char(syms(k))]
end
fprintf('Recovered: %s\n', decoded);
