-- Pontos de entrega confirmados (Radian). Banco D1 do plano grátis do Cloudflare. NÃO aplicado: só com autorização para publicar.
-- Sem nome, sem telefone, sem endereço completo do cliente: só a chave normalizada (rua|número|CEP) e a coordenada.
CREATE TABLE IF NOT EXISTS pontos (
  chave TEXT PRIMARY KEY,          -- ex.: "doutor joao silva|120|01310100"
  lat REAL NOT NULL, lon REAL NOT NULL,
  n INTEGER NOT NULL,              -- quantos aparelhos diferentes concordaram
  atualizado INTEGER NOT NULL      -- segundos desde 1970
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_pontos_atualizado ON pontos (atualizado);

-- Uma linha por (chave, aparelho): o aparelho é só um sorteio anônimo guardado como hash; repetir o mesmo ponto não soma.
CREATE TABLE IF NOT EXISTS confirmacoes (
  chave TEXT NOT NULL, disp TEXT NOT NULL,
  lat REAL NOT NULL, lon REAL NOT NULL, ts INTEGER NOT NULL,
  PRIMARY KEY (chave, disp)
) WITHOUT ROWID;

-- Limite diário por aparelho (contra envio em massa).
CREATE TABLE IF NOT EXISTS limite_diario (
  dia INTEGER NOT NULL, disp TEXT NOT NULL, qtd INTEGER NOT NULL,
  PRIMARY KEY (dia, disp)
) WITHOUT ROWID;

-- Defesa contra aparelhos falsos SEM guardar IP: só um hash curto (IP + dia + segredo) que vale 1 dia e é apagado no dia seguinte.
CREATE TABLE IF NOT EXISTS ip_dia (
  dia INTEGER NOT NULL, ip TEXT NOT NULL, qtd INTEGER NOT NULL,
  PRIMARY KEY (dia, ip)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS ip_disp (
  dia INTEGER NOT NULL, ip TEXT NOT NULL, disp TEXT NOT NULL,
  PRIMARY KEY (dia, ip, disp)
) WITHOUT ROWID;
