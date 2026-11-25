import { useLocalSearchParams } from 'expo-router';
import { RecipeView } from '@/screens/meals/recipe-view';

export default function RecipePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecipeView id={String(id)} />;
}
