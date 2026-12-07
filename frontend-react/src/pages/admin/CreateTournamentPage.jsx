import { FaPlusCircle } from 'react-icons/fa'; // For PageHeader icon
import { useNavigate } from 'react-router-dom';
import { TournamentForm } from '../../components/features/admin';
import PageHeader from '../../components/ui/page/PageHeader'; // For consistent page titles
import { useMessage } from '../../context/MessageContext';
import { useTournament } from '../../context/TournamentContext';

const CreateTournamentPage = () => {
  const { showInfo, showSuccess, showError } = useMessage();
  const { createTournament } = useTournament();
  const navigate = useNavigate();

  const handleSubmit = async (values, { setSubmitting, resetForm }) => {
    showInfo('Criando torneio...');

    const payload = {
      name: values.name,
      date: values.date,
      description: values.description,
      numPlayersExpected: values.numPlayersExpected
        ? parseInt(values.numPlayersExpected, 10)
        : null,
      bracket_type: values.bracket_type,
      entry_fee: values.entry_fee ? parseFloat(values.entry_fee) : null,
      prize_pool: values.prize_pool,
      rules: values.rules,
      status: values.status,
    };

    try {
      // O contexto faz a única chamada de criação e já seleciona o novo torneio.
      // (Antes a página chamava a API e depois o contexto, criando o torneio duas vezes.)
      const tournament = await createTournament(payload);

      if (tournament && tournament.id) {
        showSuccess('Torneio criado com sucesso!');
        resetForm();
        navigate(`/admin/tournaments/${tournament.id}`);
      } else {
        showError('Torneio criado, mas houve um problema com a resposta da API.');
        navigate('/admin/tournaments');
      }
    } catch (error) {
      console.error('Erro ao criar torneio:', error);
      showError(
        `Erro ao criar torneio: ${error.response?.data?.message || error.message || 'Erro desconhecido'}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const cardBaseClasses = 'bg-slate-800 p-6 sm:p-8 rounded-xl shadow-2xl border border-slate-700';

  return (
    <div className="container mx-auto px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="Criar Novo Torneio" icon={FaPlusCircle} iconColor="text-lime-400" />
        <div className={cardBaseClasses}>
          <TournamentForm onSubmit={handleSubmit} isEditing={false} />
        </div>
      </div>
    </div>
  );
};

export default CreateTournamentPage;
