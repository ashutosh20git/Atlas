% ITCT Lab, Expt 3: (7,4) linear block code with syndrome decoding
% Runs in Octave or MATLAB with no extra packages.

% Main program
P = [1 1 0;
     0 1 1;
     1 1 1;
     1 0 1];
G = [eye(4) P];                        % generator matrix, codeword = message then parity %[blank: eye(4) P]
H = [P' eye(3)];                       % parity check matrix %[blank: P' eye(3)]
assert(all(all(mod(G * H', 2) == 0)));

m = [1 0 1 1];
c = mod(m * G, 2);                     %[blank: m * G]
fprintf('Message %s gives codeword %s\n', num2str(m), num2str(c));

% Minimum distance: smallest weight of a non-zero codeword
dmin = 7;
for k = 1:15
  msg = bitget(k, 4:-1:1);
  dmin = min(dmin, sum(mod(msg * G, 2)));
end
fprintf('Minimum distance %d: detects %d errors, corrects %d\n', dmin, dmin - 1, floor((dmin - 1) / 2));

r = c;
r(3) = 1 - r(3);                       % flip bit 3
s = mod(r * H', 2);                    % syndrome %[blank: r * H']
pos = find(all(H == s', 1));           % the column of H equal to the syndrome
fprintf('Received %s, syndrome %s, error at bit %d\n', num2str(r), num2str(s), pos);
r(pos) = 1 - r(pos);
fprintf('Corrected %s\n', num2str(r));
